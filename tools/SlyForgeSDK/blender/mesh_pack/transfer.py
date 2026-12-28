"""Convert edited Blender corners back to a source triangle in the same slot.

The 16-bit barycentric coordinates are the only interpolation the game accepts.
Keep the native materials, palette, animation and rig authoritative. A failed
match holds that edit for review and keeps the original surface.
"""
import numpy as np

try:
    from .meshwire import bary16, require
except ImportError:
    from meshwire import bary16, require


class Surface:
    def __init__(self, part):
        require(len(part.faces) > 0, 'empty reference slot')
        self.p = part
        self.xyz = part.points[part.faces].astype(np.float64)
        self.uv = part.uv[part.faces].astype(np.float64)
        self.den = max(1e-4, float(np.linalg.norm(np.ptp(part.points,axis=0))))
        self.use_skin = bool(len(part.palette))
        self.anchors = {}
        self.used = 0
        self.error = 0.
        self.skin_error = 0.
        self.scale = 1e-5 / self.den
        self.ref = np.concatenate((self.uv, self.xyz*self.scale),axis=2)
        require(np.isfinite(self.ref).all(),'invalid source positions or UVs')
        self.basis = self.ref[:,1:,:] - self.ref[:,:1,:]
        self.inv = np.linalg.pinv(self.basis, rcond=1e-12)

    def skin(self, face, quantized):
        raw = self.p.weights[self.p.faces[face]]
        w = np.diff(np.r_[0,(np.cumsum(np.asarray(quantized,dtype=np.int64)@raw)+32767)//65535])
        d = {}
        for bone, amount in zip(self.p.palette,w):
            if amount:
                k = int(bone)
                d[k] = d.get(k,0)+int(amount)/255.
        require(sum(w)==255,'invalid original bone weights')
        return d

    def anchor(self, position, uv, skin=None):
        require(np.isfinite(position).all() and np.isfinite(uv).all(),'invalid edited coordinates')
        target = {int(b):float(w) for b,w in (skin or {}).items() if w>0}
        require(self.use_skin==bool(target),'missing or incompatible rig')
        if target:
            require(set(target)<=set(self.p.palette) and abs(sum(target.values())-1)<.01,
                    'bone outside original material palette or invalid weight total')
        key = (*map(float,position), *map(float,uv), tuple(sorted(target.items())))
        if key in self.anchors:
            return self.anchors[key]
        q = np.r_[uv,np.asarray(position)*self.scale]
        rhs = q-self.ref[:,0,:]
        ab = np.einsum('ij,ijk->ik',rhs,self.inv)
        n = len(self.ref)
        values = [np.column_stack((1.-ab.sum(1),ab))]
        # Project onto the three closed edges too. This covers collapsed UVs,
        # exact corners, repeated texture strips and a point on a seam.
        for i,j in ((0,1),(1,2),(2,0)):
            tangent = self.ref[:,j,:]-self.ref[:,i,:]
            numer = np.einsum('ij,ij->i',q-self.ref[:,i,:],tangent)
            denom = np.einsum('ij,ij->i',tangent,tangent)
            t = np.clip(numer/np.maximum(denom,1e-28),0.,1.)
            w = np.zeros((n,3))
            w[:,i] = 1.-t
            w[:,j] = t
            values.append(w)
        w = np.concatenate(values)
        candidates = np.flatnonzero(w.min(1)>=-1e-7)
        faces = candidates%n
        w = np.maximum(0.,w[candidates])
        w /= w.sum(1)[:,None]
        # Check the rounded coordinates, including seam faces with large UV spans.
        delta = np.max(np.abs(np.einsum('ij,ijk->ik',w,self.uv[faces])-uv),axis=1)
        offset = np.linalg.norm(np.einsum('ij,ijk->ik',w,self.xyz[faces])-position,axis=1)/self.den
        valid = np.flatnonzero(delta<=3e-5)
        score = offset[valid]+50.*delta[valid]
        best = None
        for idx in valid[np.argsort(score,kind='stable')]:
            face = int(faces[idx])
            quant = bary16(w[idx])
            uv_delta = float(np.max(np.abs(quant@self.uv[face]/65535.-uv)))
            if uv_delta>1.5e-4:
                continue
            err = 0.
            if target:
                actual = self.skin(face,quant)
                err = max(abs(target.get(i,0.)-actual.get(i,0.)) for i in target.keys()|actual.keys())
                if err>1.05/255.:
                    continue
            best = (face,tuple(v/65535. for v in quant))
            self.error = max(self.error,uv_delta)
            self.skin_error = max(self.skin_error,err)
            break
        require(best is not None, 'UV or skin cannot be represented in this original slot')
        self.used += 1
        self.anchors[key] = best
        return best
