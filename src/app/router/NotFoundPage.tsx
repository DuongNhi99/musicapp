import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/feedback/States';
import { ButtonLink } from '@/components/ui/Button';
import { tr } from '@/i18n';

export default function NotFoundPage() {
  return (
    <EmptyState
      icon={<Compass className="h-6 w-6" />}
      title={tr('Page not found')}
      description={tr("That page doesn't exist. Head back to your dashboard.")}
      action={<ButtonLink to="/" variant="primary">{tr('Go to dashboard')}</ButtonLink>}
      className="mt-10"
    />
  );
}
