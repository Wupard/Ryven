import React, { createRef, ReactElement, ReactNode } from 'react';

type Row = ReactElement<{ 'data-motion-version'?: string }>;
type Props = { rows: Row[]; className?: string; empty?: ReactNode };

export class MotionList extends React.Component<Props> {
  private list = createRef<HTMLDivElement>();
  private ghosts = createRef<HTMLDivElement>();

  getSnapshotBeforeUpdate(previous: Props) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return [];
    const list = this.list.current;
    if (!list || !previous.rows.length) return [];
    const keys = new Set(this.props.rows.map(row => row.key));
    const exits: HTMLElement[] = [];
    let bounds: DOMRect | undefined;
    previous.rows.forEach((row, index) => {
      if (keys.has(row.key) || exits.length >= 8) return;
      const element = list.children[index] as HTMLElement;
      const box = element.getBoundingClientRect();
      if (box.bottom <= 0 || box.top >= window.innerHeight) return;
      bounds ??= list.getBoundingClientRect();
      // Animate a visual copy while React removes the actual record immediately.
      const node = element.cloneNode(true) as HTMLElement;
      node.style.left = box.left - bounds.left + 'px';
      node.style.top = box.top - bounds.top + 'px';
      node.style.width = box.width + 'px';
      exits.push(node);
    });
    return exits;
  }

  componentDidUpdate(previous: Props, _: unknown, exits: ReturnType<MotionList['getSnapshotBeforeUpdate']>) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const list = this.list.current;
    const ghosts = this.ghosts.current;
    if (!list || !ghosts) return;
    let easing: string | undefined;
    const readEasing = () => easing ??= getComputedStyle(list).getPropertyValue('--motion-ease').trim();
    const versions = new Map(previous.rows.map(row => [row.key, row.props['data-motion-version']]));
    this.props.rows.forEach((row, index) => {
      const inserted = !versions.has(row.key);
      if (inserted || versions.get(row.key) !== row.props['data-motion-version']) {
        list.children[index].animate([
          { opacity: inserted ? 0 : .65, translate: inserted ? '0 4px' : 'none' },
          { opacity: 1, translate: 'none' },
        ], { duration: 190, easing: readEasing() });
      }
    });
    for (const node of exits) {
      ghosts.append(node);
      const motion = node.animate([{ opacity: 1 }, { opacity: 0, translate: '0 4px' }], { duration: 180, easing: readEasing() });
      motion.onfinish = motion.oncancel = () => node.remove();
    }
  }

  render() {
    const { rows, className = '', empty } = this.props;
    return <div ref={this.list} className={`motion-list ${className}`}>
      {rows.length ? rows : empty}
      <div ref={this.ghosts} className="motion-list-ghosts" inert aria-hidden="true" />
    </div>;
  }
}
