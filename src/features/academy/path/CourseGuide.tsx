import { Link } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { Badge, SampleTag } from '@/components/ui/display';
import { getCourse, INSTRUMENT_LABEL, type Course } from '@/data/courses';
import { LevelBadge, minutesLabel } from '../academyUi';
import { tr } from '@/i18n';
import { trx } from '@/i18n/rich';

/** What the course covers and what it expects, one tap away from the path. */
export function CourseGuide({ course, open, onClose }: { course: Course; open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={course.title}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          <LevelBadge level={course.level} />
          <Badge>{INSTRUMENT_LABEL[course.instrument]}</Badge>
          <Badge>{tr('{count} lessons', { count: course.lessons.length })}</Badge>
          <Badge>{minutesLabel(course.estimatedMinutes)}</Badge>
          {course.sample && <SampleTag />}
        </div>
        <p className="text-[15px] leading-relaxed text-muted">{course.description}</p>
        <div>
          <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-subtle">{tr('Prerequisites')}</h3>
          {course.prerequisites.length ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted marker:text-subtle">
              {course.prerequisites.map((p) => {
                const pre = getCourse(p);
                return (
                  <li key={p}>
                    {pre
                      ? trx('Recommended first: {title}', {
                          title: (
                            <Link to={`/learn/${pre.id}`} onClick={onClose} className="font-semibold text-amber hover:underline">
                              {pre.title}
                            </Link>
                          ),
                        })
                      : p}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">{tr('None — start right away.')}</p>
          )}
        </div>
        <div>
          <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-subtle">{tr('Topics')}</h3>
          <div className="flex flex-wrap gap-1.5">
            {course.tags.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
        </div>
        {course.sample && <p className="text-xs text-subtle">{tr('Original sample content written for MUSORA. No videos are included.')}</p>}
      </div>
    </Modal>
  );
}
