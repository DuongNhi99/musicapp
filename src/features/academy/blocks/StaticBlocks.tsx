import { useMemo } from 'react';
import { AlertTriangle, Info, Lightbulb, Play, Video, ArrowRight } from 'lucide-react';
import { ButtonLink, Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/display';
import { ChordDiagram } from '@/components/music/ChordDiagram';
import { PianoKeyboard, type KeyTone } from '@/components/music/PianoKeyboard';
import { Fretboard, posKey, type FretMark } from '@/components/music/Fretboard';
import { cn } from '@/utils/cn';
import { pretty } from '@/utils/music/notes';
import type { CalloutBlock, ChordDiagramBlock, FretboardDiagramBlock, ListBlock, PianoDiagramBlock, TextBlock, VideoPlaceholderBlock } from '@/data/courses';
import { SURFACE_STRING_NAMES, SURFACE_TUNING, fretChord, voicingMidi } from '@/data/courses/shapes';
import { useBankInstrument } from '../audio/InstrumentBank';
import { playNow } from '../audio/useSequencePlayer';
import { RichText } from './RichText';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

export function TextView({ block }: { block: TextBlock }) {
  return (
    <section className="space-y-3">
      {block.title && <h2 className="text-lg font-extrabold tracking-tight text-fg">{block.title}</h2>}
      {block.paragraphs.map((p, i) => (
        <p key={i} className="text-[15px] leading-relaxed text-muted">
          <RichText text={p} />
        </p>
      ))}
    </section>
  );
}

export function ListView({ block }: { block: ListBlock }) {
  const Tag = block.ordered ? 'ol' : 'ul';
  return (
    <section>
      {block.title && <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-subtle">{block.title}</h3>}
      <Tag className={cn('space-y-1.5 pl-5 text-[15px] leading-relaxed text-muted', block.ordered ? 'list-decimal' : 'list-disc', 'marker:text-amber')}>
        {block.items.map((it, i) => (
          <li key={i}>
            <RichText text={it} />
          </li>
        ))}
      </Tag>
    </section>
  );
}

export function CalloutView({ block }: { block: CalloutBlock }) {
  const tone = {
    tip: { icon: <Lightbulb className="h-4 w-4" />, cls: 'border-amber/30 bg-amber-soft', ic: 'text-amber', label: tr('Tip') },
    info: { icon: <Info className="h-4 w-4" />, cls: 'border-blue/30 bg-blue-soft', ic: 'text-blue', label: tr('Note##callout') },
    warning: { icon: <AlertTriangle className="h-4 w-4" />, cls: 'border-red/30 bg-red-soft', ic: 'text-red', label: tr('Watch out') },
  }[block.tone];
  return (
    <aside className={cn('flex gap-3 rounded-xl border p-3 sm:p-4', tone.cls)}>
      <div className={cn('mt-0.5 shrink-0', tone.ic)}>{tone.icon}</div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-fg">{block.title ?? tone.label}</div>
        <p className="mt-0.5 text-sm leading-relaxed text-muted">
          <RichText text={block.text} />
        </p>
        {block.link && (
          <ButtonLink to={block.link.to} size="sm" variant="secondary" className="mt-2" icon={<ArrowRight className="h-3.5 w-3.5" />}>
            {block.link.label}
          </ButtonLink>
        )}
      </div>
    </aside>
  );
}

/** Honest placeholder: this sample course ships without video. */
export function VideoPlaceholderView({ block }: { block: VideoPlaceholderBlock }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-dashed border-line-strong bg-elevated/40" aria-label={tr('Video placeholder: {title}', { title: block.title })}>
      <div className="flex aspect-video max-h-64 w-full flex-col items-center justify-center gap-2 px-4 text-center">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-elevated text-subtle">
          <Video className="h-6 w-6" />
        </div>
        <Badge tone="neutral">{tr('Placeholder')}</Badge>
        <p className="text-sm font-bold text-fg">{tr('Video not included in this sample course')}</p>
        <p className="max-w-sm text-xs text-muted">
          {trx('Planned video: {title}', { title: <span className="font-semibold text-fg">{block.title}</span> })}
          {block.minutes ? <span className="font-mono"> {tr('· ~{minutes} min', { minutes: block.minutes })}</span> : null}. {block.description}
        </p>
      </div>
    </figure>
  );
}

export function ChordDiagramView({ block }: { block: ChordDiagramBlock }) {
  const { instrument } = useBankInstrument(block.instrument === 'guitar' ? 'nylon-guitar' : 'ukulele');
  const shapes = useMemo(() => block.chords.map((c) => ({ symbol: c, voicing: fretChord(c, block.instrument) })), [block]);
  const names = SURFACE_STRING_NAMES[block.instrument];
  return (
    <figure className="rounded-xl border border-line bg-surface p-3 sm:p-4">
      <div className="flex flex-wrap justify-center gap-3 sm:gap-5">
        {shapes.map(({ symbol, voicing }) =>
          block.playable ? (
            <button
              key={symbol}
              type="button"
              onClick={() => void playNow(instrument, voicingMidi(voicing, block.instrument), 'strum')}
              className="group rounded-xl p-1 transition-colors hover:bg-elevated"
              aria-label={tr('Play {symbol}', { symbol })}
              title={tr('Play {symbol}', { symbol: pretty(symbol) })}
            >
              <ChordDiagram voicing={voicing} title={symbol} stringNames={names} />
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-subtle group-hover:text-amber">
                <Play className="h-3 w-3" /> {tr('Play')}
              </span>
            </button>
          ) : (
            <ChordDiagram key={symbol} voicing={voicing} title={symbol} stringNames={names} />
          ),
        )}
      </div>
      {block.caption && <figcaption className="mt-2 text-center text-xs text-muted">{block.caption}</figcaption>}
    </figure>
  );
}

export function PianoDiagramView({ block }: { block: PianoDiagramBlock }) {
  const { instrument } = useBankInstrument('grand-piano', !!block.play);
  const highlights = useMemo(() => {
    const m = new Map<number, KeyTone>();
    block.secondary?.forEach((n) => m.set(n, 'blue'));
    block.highlight.forEach((n) => m.set(n, 'amber'));
    return m;
  }, [block]);
  return (
    <figure className="rounded-xl border border-line bg-surface p-3 sm:p-4">
      {(block.title || block.play) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          {block.title && <figcaption className="text-sm font-bold text-fg">{block.title}</figcaption>}
          {block.play && (
            <Button size="sm" icon={<Play className="h-3.5 w-3.5" />} onClick={() => void playNow(instrument, block.highlight, block.play === 'chord' ? 'chord' : 'melody', 0.42)}>
              {tr('Play')}
            </Button>
          )}
        </div>
      )}
      <PianoKeyboard startMidi={block.range[0]} endMidi={block.range[1]} highlights={highlights} labels={block.labels ?? 'c'} height={120} minWhiteWidth={26} showMinimap={false} ariaLabel={block.title ?? tr('Piano diagram')} />
      {block.caption && <p className="mt-2 text-xs text-muted">{block.caption}</p>}
    </figure>
  );
}

export function FretboardDiagramView({ block }: { block: FretboardDiagramBlock }) {
  const { instrument } = useBankInstrument(block.instrument === 'guitar' ? 'nylon-guitar' : block.instrument === 'bass' ? 'bass-guitar' : 'ukulele');
  const marks = useMemo(() => {
    const m = new Map<string, FretMark>();
    block.marks.forEach((x) => m.set(posKey(x.string, x.fret), { tone: x.tone ?? 'amber', label: x.label }));
    return m;
  }, [block]);
  return (
    <figure className="rounded-xl border border-line bg-surface p-3 sm:p-4">
      {block.title && <figcaption className="mb-2 text-sm font-bold text-fg">{block.title}</figcaption>}
      <Fretboard
        tuning={SURFACE_TUNING[block.instrument]}
        frets={block.frets}
        marks={marks}
        noteLabels={block.noteLabels ?? 'marked'}
        stringNames={SURFACE_STRING_NAMES[block.instrument]}
        onPlay={(_s, _f, midi) => void playNow(instrument, [midi])}
        ariaLabel={block.title ?? tr('Fretboard diagram')}
      />
      {block.caption && <p className="mt-2 text-xs text-muted">{block.caption}</p>}
    </figure>
  );
}

