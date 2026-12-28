import { Fragment, type ReactNode } from 'react';
import { tr } from './index';

/**
 * `tr` for sentences that contain elements. The whole sentence is one message,
 * so a translation can move the elements around:
 * `trx('Next: {title} · {minutes} min', { title: <strong>…</strong>, minutes })`
 */
export function trx(key: string, params: Record<string, ReactNode>): ReactNode {
  return (
    <>
      {tr(key)
        .split(/(\{\w+\})/)
        .map((part, i) => {
          const name = /^\{(\w+)\}$/.exec(part)?.[1];
          return <Fragment key={i}>{name && name in params ? params[name] : part}</Fragment>;
        })}
    </>
  );
}
