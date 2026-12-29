// Read-only local replay of a v2 diagnostic capture. No guest code or URLs.
(() => {
    'use strict';
    const maxBytes = 64 * 1024 * 1024;
    const modes = ['colour', 'depth', 'normals', 'lights', 'authored', 'authored-only'];
    const errors = {
        file: ['Select a local .sfcapture file up to 64 MiB.', 'Kies een lokaal .sfcapture-bestand van maximaal 64 MiB.'],
        hash: ['The capture failed its integrity check.', 'De integriteitscontrole van de opname is mislukt.'],
        crypto: ['Use HTTPS or localhost to verify captures.', 'Gebruik HTTPS of localhost om opnamen te controleren.'],
        format: ['Invalid or unsupported capture.', 'Ongeldige of niet-ondersteunde opname.'],
        camera: ['The depth and camera data are incompatible.', 'De diepte en de cameragegevens zijn niet verenigbaar.'],
        grid: ['The lights or tile masks are inconsistent.', 'De lampen of tegelmaskers komen niet overeen.'],
        points: ['Choose a valid v2 light setup and a game capture.', 'Kies geldige v2-lampen en een spelopname.'],
        gpu: ['This view requires WebGL 2 at the captured resolution.', 'Deze weergave vereist WebGL 2 op de opgenomen resolutie.'],
        lost: ['Graphics context lost. Waiting for recovery.', 'Grafische context verloren. Wachten op herstel.'],
        closed: ['Reopen this capture to continue.', 'Open de opname opnieuw om verder te gaan.']
    };
    function failure(code) {
        const [en, nl] = errors[code];
        return Object.assign(new Error(en), { en, nl, code });
    }
    function check(condition, code = 'format') {
        if (!condition) throw failure(code);
    }
    function header(view, size) {
        const u32 = i => view.getUint32(i, true), u16 = i => view.getUint16(i, true);
        check('SFCAP2\r\n'.split('').every((ch, i) => ch.charCodeAt(0) === view.getUint8(i)));
        check(u16(8) === 1 && u16(36) === 1 && u16(38) === 0 && u32(60) === 192);
        const backend = ['', 'opengl', 'vulkan', 'synthetic'][view.getUint8(10)];
        const synthetic = backend === 'synthetic';
        check(backend && view.getUint8(11) === (synthetic ? 2 : 1));
        const width = u32(12), height = u32(16), world = u32(20), frame = u32(28);
        const capacity = u16(32), submitted = u16(34), pixels = width * height;
        check(width && height && width <= 4096 && height <= 4096 && pixels <= 4096 * 2160 && world <= 65535);
        check(capacity <= 128 && submitted <= capacity && u32(40) === pixels * 4 && u32(44) === pixels * 3);
        check(size === 192 + 36 * submitted + 2304 + pixels * 7 + 32);
        return Object.freeze({ width, height, backend, world, frame, submitted, capacity, synthetic });
    }
    function camera(m, inv, eye) {
        check(!m[2] && !m[6] && !m[10] && m[14] > 0 && Math.abs(Math.hypot(m[3], m[7], m[11]) - 1) < .05, 'camera');
        for (const i of [0, 1, 3]) {
            let sum = m[i + 12], scale = Math.abs(sum);
            for (let j = 0; j < 3; j++) {
                const t = m[i + j * 4] * eye[j];
                sum += t;
                scale += Math.abs(t);
            }
            check(Math.abs(sum) <= .001 + 5e-6 * scale, 'camera');
        }
        for (const [a, b] of [[m, inv], [inv, m]]) {
            for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
                let sum = 0, scale = 0;
                for (let k = 0; k < 4; k++) {
                    const t = a[i + k * 4] * b[k + j * 4];
                    sum += t;
                    scale += Math.abs(t);
                }
                check(Math.abs(sum - (i === j ? 1 : 0)) <= .001 + 1e-5 * scale, 'camera');
            }
        }
    }
    // Both sets of lights share the camera and tile convention, never storage.
    function tileWriter(data, m, eye) {
        const masks = new Uint32Array(data, 4096);
        const row = i => [m[i], m[i+4], m[i+8], m[i+12]];
        const w = row(3), z = row(2);
        const edges = (r, n) => Array.from({ length: n + 1 },
            (_, i) => r.map((v, j) => v - (2 * i / n - 1) * w[j]));
        const columns = edges(row(0), 16), rows = edges(row(1), 9);
        const near = w.map((v, j) => v - z[j]);
        return (i, [x, y, p, radius]) => {
            const bound = radius + 4e-6 * Math.max(1, ...[x, y, p, ...eye].map(Math.abs));
            const inside = ([a, b, c, d], s = 1) =>
                s * (a*x + b*y + c*p + d) >= -bound * Math.hypot(a, b, c);
            if (!inside(z) || !inside(near)) return false;
            const cells = axis => axis.slice(1).map((right, j) => inside(axis[j]) && inside(right, -1));
            const xs = cells(columns), ys = cells(rows);
            if (!xs.some(Boolean) || !ys.some(Boolean)) return false;
            for (let j = 0; j < 9; j++) if (ys[j]) {
                for (let k = 0; k < 16; k++) if (xs[k]) {
                    masks[4*(j*16+k) + (i >>> 5)] |= 1 << (i & 31);
                }
            }
            return true;
        };
    }
    function lightGrid(view, info, eye, m) {
        // Expand the fixed-size UBO locally. No untrusted shader, binding
        // index, buffer size or texture format is ever passed to WebGL.
        const data = new ArrayBuffer(6400);
        const records = new Float32Array(data, 0, 1024), masks = new Uint32Array(data, 4096);
        const add = tileWriter(data, m, eye);
        let id = 0, offset = 192;
        for (let i = 0; i < info.submitted; i++, offset += 36) {
            const next = view.getUint32(offset, true);
            check(next > id, 'grid');
            id = next;
            const source = Array.from({ length: 8 }, (_, j) => view.getFloat32(offset + 4 + j*4, true));
            const [x, y, p, radius, r, g, b, power] = source;
            check(source.every(Number.isFinite) && radius > .0001 &&
                  Math.max(Math.abs(x), Math.abs(y), Math.abs(p), radius) <= 1e8 &&
                  Math.min(r, g, b, power) >= 0 && Math.max(r, g, b) > 0 &&
                  Math.max(r, g, b, power) <= 65504 && add(i, source), 'grid');
            records.set(source, 8 * i);
        }
        for (let i = 0; i < masks.length; i++) check(masks[i] === view.getUint32(offset + i*4, true), 'grid');
        return data;
    }
    function authoredGrid(source, model) {
        // Input is the parsed v2 project. Recheck all values used for upload
        // so an invalid live edit cannot partially replace the previous view.
        const { world, synthetic } = source.info;
        check(!synthetic && world <= 39 && model?.version === 2 &&
              ['raster', 'screen', 'hybrid', 'software'].includes(model.technique) &&
              Array.isArray(model.passes) && model.params && typeof model.params === 'object' &&
              !Array.isArray(model.params), 'points');
        const { points = [], params: { power = .65 } } = model;
        check(Array.isArray(points) && points.length <= 128 &&
              Number.isFinite(power) && power >= 0 && power <= 2, 'points');
        const enabled = model.technique !== 'raster' && model.passes.includes('lights');
        const ids = new Set(), selected = [];
        for (const point of points) {
            check(Array.isArray(point) && point.length === 10 &&
                  Array.from(point).every(v => Number.isInteger(v) && !Object.is(v, -0)), 'points');
            const [id, record, x, y, z, radius, red, green, blue, percent] = point;
            check(id > 0 && id <= 65535 && !ids.has(id) && record >= 0 && record <= 39 &&
                  Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 1e6 &&
                  radius >= 10 && radius <= 1200 && percent >= 1 && percent <= 200 &&
                  Math.min(red, green, blue) >= 0 && Math.max(red, green, blue) <= 255 &&
                  red + green + blue > 0, 'points');
            ids.add(id);
            if (record === world) selected.push(point);
        }
        const grid = new ArrayBuffer(6400), records = new Float32Array(grid, 0, 1024);
        const add = tileWriter(grid, source.m, source.eye);
        const linear = code => {
            const s = code / 255;
            return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
        };
        // Match the native ID order. Preview every matching project point
        // without competing with recorded lamps for a runtime quality budget.
        if (enabled && power) selected.sort((a, b) => a[0] - b[0]).forEach((point, i) => {
            const [, , x, y, z, radius, r, g, b, percent] = point;
            const entry = [x, y, z, radius, linear(r), linear(g), linear(b), percent * .01];
            if (add(i, entry)) records.set(entry, 8 * i);
        });
        return { grid, stats: Object.freeze({enabled, world, matching: selected.length, total: points.length, power}) };
    }
    async function read(file) {
        check(file instanceof Blob && file.size <= maxBytes, 'file');
        check(file.size >= 2535);
        // Validate the declared extent before allocating the full payload.
        header(new DataView(await file.slice(0, 192).arrayBuffer()), file.size);
        check(globalThis.crypto?.subtle, 'crypto');
        const bytes = await file.arrayBuffer(), view = new DataView(bytes);
        const info = header(view, bytes.byteLength);
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes, 0, bytes.byteLength - 32)));
        const expected = new Uint8Array(bytes, bytes.byteLength - 32);
        check(hash.every((v, i) => expected[i] === v), 'hash');
        const vector = (start, length, limit) => {
            const result = Array.from({length}, (_, i) => view.getFloat32(start + 4*i, true));
            check(result.every(v => Math.abs(v) <= limit), 'camera');
            return result;
        };
        const eye = vector(48, 3, 1e8), m = vector(64, 16, 1e9), inv = vector(128, 16, 1e9);
        camera(m, inv, eye);
        const grid = lightGrid(view, info, eye, m);
        const start = 192 + 36 * info.submitted + 2304, n = info.width * info.height;
        const colour = new Uint8Array(bytes, start, n * 4);
        for (let i = 3; i < colour.length; i += 4) check(colour[i] === 255);
        return {info, eye, m, inv, grid, colour, depth: new Uint8Array(bytes, start + n * 4, n * 3)};
    }
    const vertex = `#version 300 es
void main() {
    vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(p*2.-1.,0.,1.);
}`;
    const fragment = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D colour;
uniform highp usampler2D depthBytes;
uniform mat4 inverseCamera;
uniform vec3 eye;
uniform int mode;
uniform float diffusePower;
layout(std140) uniform Lights {
    vec4 lights[256];
    uvec4 masks[144];
};
out vec4 result;

ivec2 storagePixel(ivec2 p) {
    ivec2 size=textureSize(depthBytes,0);
    return clamp(ivec2(p.x,size.y-1-p.y),ivec2(0),size-1);
}
float depthAt(ivec2 p) {
    uvec3 b=texelFetch(depthBytes,storagePixel(p),0).rgb;
    return float(b.r|(b.g<<8u)|(b.b<<16u))/16777215.;
}
vec2 uvAt(ivec2 p) {
    return (vec2(p)+.5)/vec2(textureSize(depthBytes,0));
}
vec3 worldAt(ivec2 p) {
    vec4 v=inverseCamera*vec4(uvAt(p)*2.-1.,max(depthAt(p),1.e-8),1.);
    return v.xyz/max(v.w,1.e-12);
}
vec3 normalAt(ivec2 q,vec3 p) {
    ivec2 dx=ivec2(1,0),dy=ivec2(0,1);
    vec3 a=worldAt(q+dx)-p,b=p-worldAt(q-dx);
    vec3 c=worldAt(q+dy)-p,d=p-worldAt(q-dy);
    vec3 n=cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(d,d)?c:d);
    return n*inversesqrt(max(dot(n,n),1.e-12))*(dot(n,eye-p)<0.?-1.:1.);
}
vec3 directLight(vec2 uv,vec3 p,vec3 n) {
    ivec2 tile=clamp(ivec2(uv*vec2(16,9)),ivec2(0),ivec2(15,8));
    uvec4 mask=masks[tile.y*16+tile.x];
    vec3 sum=vec3(0.);
    for(int w=0;w<4;++w) {
        uint bits=mask[w];
        for(int b=0;b<32 && bits!=0u;++b) {
            uint bit=bits&1u;
            bits>>=1;
            if(bit==0u) continue;
            int idx=2*(32*w+b);
            vec4 source=lights[idx],colourPower=lights[idx+1];
            vec3 diff=source.xyz-p;
            float d2=dot(diff,diff),r2=source.w*source.w;
            if(d2>=r2 || d2<=1.e-8) continue;
            float diffused=max(dot(n,diff*inversesqrt(d2)),0.);
            float a=1.-d2/r2;
            sum+=colourPower.rgb*colourPower.w*(a*a*diffused);
        }
    }
    return sum;
}
vec3 encode(vec3 linearRGB) {
    vec3 c=clamp(linearRGB,0.,1.);
    return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.00313081),c));
}
vec3 decode(vec3 c) {
    return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045001),c));
}
void main() {
    ivec2 q=ivec2(gl_FragCoord.xy);
    result=vec4(0.,0.,0.,1.);
    if(mode==0 || mode==4) result=texelFetch(colour,storagePixel(q),0);
    if(mode==0 || (mode>=4 && diffusePower<=0.)) return;
    if(depthAt(q)<=.000001) return;
    vec3 p=worldAt(q);
    if(mode==1) { result.rgb=vec3(1./(1.+length(p-eye)/1500.)); return; }
    vec3 n=normalAt(q,p);
    if(dot(n,n)<.95) return;
    if(mode==2) { result.rgb=.5+.5*n; return; }
    vec3 incident=directLight(uvAt(q),p,n);
    if(mode==3) { result.rgb=encode(incident); return; }
    if(!any(greaterThan(incident,vec3(0.)))) return;
    // Same direct diffuse as native Local and Diffuse. The input already
    // contains forward lighting. Never add recorded lamps a second time.
    vec3 base=decode(texelFetch(colour,storagePixel(q),0).rgb);
    vec3 diffuse=incident*base*diffusePower;
    result.rgb=encode(mode==4?base+diffuse*(1.-base):diffuse);
}`;

    function renderer(canvas, source) {
        const { width, height } = source.info;
        canvas.width = width;
        canvas.height = height;
        const gl = canvas.getContext('webgl2', {alpha: false, antialias: false, depth: false,
            stencil: false, preserveDrawingBuffer: true});
        check(gl && !gl.isContextLost(), 'gpu');
        const cleanup = [];
        const dispose = () => {
            gl.useProgram(null);
            while (cleanup.length) cleanup.pop()();
        };
        function own(type) {
            const object = gl['create' + type]();
            check(object, 'gpu');
            cleanup.push(() => gl['delete' + type](object));
            return object;
        }
        try {
            check(width === gl.drawingBufferWidth && height === gl.drawingBufferHeight &&
                  Math.max(width, height) <= gl.getParameter(gl.MAX_TEXTURE_SIZE), 'gpu');
            const program = own('Program');
            for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
                const shader = gl.createShader(type);
                check(shader, 'gpu');
                gl.shaderSource(shader, code);
                gl.compileShader(shader);
                gl.attachShader(program, shader);
                gl.deleteShader(shader);
                check(gl.getShaderParameter(shader, gl.COMPILE_STATUS), 'gpu');
            }
            gl.linkProgram(program);
            check(gl.getProgramParameter(program, gl.LINK_STATUS), 'gpu');
            gl.useProgram(program);
            const location = name => gl.getUniformLocation(program, name);
            gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
            for (const [unit, name, internal, format, bytes] of [
                [0, 'colour', gl.RGBA8, gl.RGBA, source.colour],
                [1, 'depthBytes', gl.RGB8UI, gl.RGB_INTEGER, source.depth]
            ]) {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(gl.TEXTURE_2D, own('Texture'));
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, gl.UNSIGNED_BYTE, bytes);
                gl.uniform1i(location(name), unit);
            }
            gl.uniformMatrix4fv(location('inverseCamera'), false, source.inv);
            gl.uniform3fv(location('eye'), source.eye);
            const block = own('Buffer');
            gl.bindBuffer(gl.UNIFORM_BUFFER, block);
            gl.bufferData(gl.UNIFORM_BUFFER, source.grid, gl.STATIC_DRAW);
            gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, block);
            gl.uniformBlockBinding(program, gl.getUniformBlockIndex(program, 'Lights'), 0);
            gl.viewport(0, 0, width, height);
            gl.disable(gl.DITHER);
            check(gl.getError() === gl.NO_ERROR, 'gpu');
            let ownBlock;
            return { dispose, draw(mode, project) {
                check(!gl.isContextLost(), 'lost');
                if (project) {
                    ownBlock ??= own('Buffer');
                    gl.bindBuffer(gl.UNIFORM_BUFFER, ownBlock);
                    gl.bufferData(gl.UNIFORM_BUFFER, project.grid, gl.DYNAMIC_DRAW);
                }
                gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, project ? ownBlock : block);
                const stats = project?.stats;
                gl.uniform1f(location('diffusePower'), stats?.enabled && stats.matching ? stats.power : 0);
                gl.uniform1i(location('mode'), mode);
                gl.drawArrays(gl.TRIANGLES, 0, 3);
                check(gl.getError() === gl.NO_ERROR, 'gpu');
            }};
        } catch (error) {
            dispose();
            throw error;
        }
    }

    // Both PNG planes start at the top. Unproject the centre of exactly
    // one selected source pixel in the same reversed-Z convention as sfWorld.
    function surfacePoint(info, inverse, depth, x, y) {
        const { width, height, world } = info;
        if (world > 39 || !Number.isInteger(x) || !Number.isInteger(y) ||
            x < 0 || x >= width || y < 0 || y >= height) return null;
        const start = (y * width + x) * 3;
        const d = (depth[start] | (depth[start + 1] << 8) | (depth[start + 2] << 16)) / 16777215;
        if (d <= .000001) return null;
        const u = (x + .5) * 2 / width - 1, v = 1 - (y + .5) * 2 / height;
        const row = i => inverse[i]*u + inverse[i+4]*v + inverse[i+8]*d + inverse[i+12];
        const w = row(3);
        if (!(w > 1e-12)) return null;
        const cm = [row(0)/w, row(1)/w, row(2)/w];
        if (!cm.every(value => Math.abs(value) <= 1000000)) return null;
        const [px, py, pz] = cm.map(value => Math.round(value) || 0);
        return Object.freeze({world, x: px, y: py, z: pz});
    }

    async function open(file) {
        let source;
        try {
            source = await read(file);
        } catch (error) {
            throw error?.en ? error : failure('file');
        }
        let canvas, engine, lastMode = 'colour', lastProject, lost = false;
        function onLoss(event) {
            event.preventDefault();
            lost = true;
            engine = null;
        }
        function onRestore() {
            lost = false;
            try { render(canvas, lastMode, lastProject); }
            catch (error) { canvas.dispatchEvent(new CustomEvent('slyforge-replay-error', {detail: error})); }
        }
        function detach() {
            canvas?.removeEventListener('webglcontextlost', onLoss);
            canvas?.removeEventListener('webglcontextrestored', onRestore);
            engine?.dispose();
            canvas = engine = null;
            lost = false;
        }
        function draw(target, mode = 'colour', model) {
            check(source, 'closed');
            check(target instanceof HTMLCanvasElement && modes.includes(mode), 'gpu');
            const project = mode === 'authored' || mode === 'authored-only' ? authoredGrid(source, model) : null;
            render(target, mode, project);
        }
        function render(target, mode, project) {
            if (canvas !== target) {
                detach();
                canvas = target;
                canvas.addEventListener('webglcontextlost', onLoss);
                canvas.addEventListener('webglcontextrestored', onRestore);
            }
            check(!lost, 'lost');
            try {
                engine ??= renderer(canvas, source);
                engine.draw(modes.indexOf(mode), project);
                lastMode = mode;
                lastProject = project;
            } catch (error) {
                throw error?.en ? error : failure('gpu');
            }
        }
        function colour() {
            check(source, 'closed');
            // Return just the top-down RGBA8 pixels. The caller cannot
            // mutate the source or inspect adjacent camera and depth bytes.
            return source.colour.slice();
        }
        // The UI accounts for any letterboxing before passing source pixels.
        // One synchronous selection per real action. No pointer-move sampling,
        // depth export, project mutation or synthetic fixture placement.
        const used = new WeakSet();
        function position(x, y, event) {
            if (!source || source.info.synthetic || !engine || lost ||
                !(event instanceof Event) || !event.isTrusted || event.currentTarget !== canvas ||
                used.has(event)) return null;
            const click = event instanceof MouseEvent && event.button === 0 &&
                (event.type === 'click' || (event.type === 'pointerup' && event.isPrimary));
            const key = event instanceof KeyboardEvent && event.type === 'keydown' && !event.repeat &&
                (event.key === 'Enter' || event.key === ' ') && document.activeElement === canvas;
            if (!click && !key) return null;
            used.add(event);
            return surfacePoint(source.info, source.inv, source.depth, x, y);
        }
        return Object.freeze({info: source.info, draw, colour, position, stats: () => lastProject?.stats ?? null,
            dispose() { detach(); source = lastProject = null; }});
    }
    window.studioReplay = Object.freeze({open, maxBytes});
})();
