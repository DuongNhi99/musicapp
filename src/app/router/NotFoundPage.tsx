import { Compass } from 'lucide-react';
import { EmptyState } from '@/components/feedback/States';
import { ButtonLink } from '@/components/ui/Button';

export default function NotFoundPage() {
  return (
    <EmptyState
      icon={<Compass className="h-6 w-6" />}
      title="Page not found"
      description="That page doesn't exist. Head back to your dashboard."
      action={<ButtonLink to="/" variant="primary">Go to dashboard</ButtonLink>}
      className="mt-10"
    />
  );
}
