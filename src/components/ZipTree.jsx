import { useState, memo } from 'react';

/** Natural sort: "9A" before "10A", "08B" before "9A1" */
const naturalCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

function sortChildren(children) {
  return Object.values(children).sort((a, b) => {
    // directories first, then by name
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return naturalCompare(a.name, b.name);
  });
}

const TreeNode = memo(function TreeNode({ node, depth = 0, selectedPath, onSelect }) {
  const [open, setOpen] = useState(depth < 2);
  const isSelected = node.path === selectedPath;
  const isMarkdown = node.name.endsWith('.md');
  const isPdf = node.name.endsWith('.pdf');
  const isImage = /\.(png|jpg|jpeg|gif|svg|webp|ico)$/i.test(node.name);

  let icon = '';
  if (node.isDir) {
    icon = open ? '▾' : '▸';
  } else if (isImage) {
    icon = 'IMG';
  } else if (isPdf) {
    icon = 'PDF';
  } else if (isMarkdown) {
    icon = 'MD';
  } else {
    icon = '·';
  }

  const cls = ['tree__item', isSelected ? 'tree__item--selected' : '', 'tree__item--clickable']
    .filter(Boolean)
    .join(' ');

  return (
    <div>
      <button
        type="button"
        className={cls}
        title={node.path}
        aria-expanded={node.isDir ? open : undefined}
        aria-current={isSelected ? 'page' : undefined}
        style={{ paddingLeft: `${depth * 1.2 + 0.5}rem` }}
        onClick={() => {
          if (node.isDir) setOpen(!open);
          else onSelect(node);
        }}
      >
        <span aria-hidden="true" className="tree__icon">
          {icon}
        </span>
        <span className="tree__name">{node.name}</span>
      </button>
      {node.isDir &&
        open &&
        node.children &&
        sortChildren(node.children).map((c) => (
          <TreeNode key={c.path} node={c} depth={depth + 1} selectedPath={selectedPath} onSelect={onSelect} />
        ))}
    </div>
  );
});

export default memo(function ZipTree({ tree, selectedPath, onSelect }) {
  if (!tree) return null;
  return (
    <div className="tree">
      {sortChildren(tree.children || {}).map((child) => (
        <TreeNode key={child.path} node={child} depth={0} selectedPath={selectedPath} onSelect={onSelect} />
      ))}
    </div>
  );
});
