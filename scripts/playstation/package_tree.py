"""Complete the GP4 directory tree required by LibOrbisPkg for nested files."""
from pathlib import Path, PurePosixPath
from xml.etree import ElementTree as ET
import sys


def complete(project):
    tree = ET.parse(project)
    root = tree.getroot()
    files = root.find('files')
    if files is None:
        raise ValueError('Missing GP4 file list')
    directories = root.find('rootdir')
    if directories is None:
        directories = ET.SubElement(root, 'rootdir')
    for child in list(directories):
        directories.remove(child)
    known = {(): directories}
    targets = set()

    def register(name):
        path = PurePosixPath(name)
        if path.is_absolute() or '..' in path.parts or path.as_posix() != name or '\\' in name:
            raise ValueError(f'Invalid target {name}')
        if name in targets or not (project.parent / name).is_file():
            raise ValueError(f'Duplicate or missing file {name}')
        targets.add(name)
        parent = ()
        for component in path.parts[:-1]:
            key = parent + (component,)
            if key not in known:
                known[key] = ET.SubElement(known[parent], 'dir', targ_name=component)
            parent = key

    for item in files.findall('file'):
        register(item.attrib['targ_path'])
    # Private local builds can add a directory with spaces and more files
    # than can fit on a single command line. The CI package has no data tree.
    data = project.parent / 'data'
    if data.is_dir():
        for source in sorted(data.rglob('*')):
            if source.is_symlink():
                raise ValueError('Links are not supported in the data directory')
            if source.is_file():
                name = source.relative_to(project.parent).as_posix()
                register(name)
                ET.SubElement(files, 'file', targ_path=name, orig_path=name)
    tree.write(project, encoding='utf-8', xml_declaration=True)
    print(f'GP4 inventory verified: {len(targets)} files in {len(known)} directories')


if __name__ == '__main__':
    complete(Path(sys.argv[1]))
