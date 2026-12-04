import { ExternalLink } from "lucide-react";

export type ViewingDetailsProps = {
  title: string;
  description: string;
  rulebookUrl: string;
};

export function ViewingDetails({ title, description, rulebookUrl }: ViewingDetailsProps) {
  return (
    <section className="min-w-0">
      <h1 className="break-words text-2xl font-semibold leading-tight sm:text-3xl" data-testid="text-event-title">{title}</h1>
      {description && <p className="mt-3 max-w-3xl whitespace-pre-wrap break-words text-sm leading-relaxed opacity-80" data-testid="text-event-description">{description}</p>}
      {rulebookUrl && (
        <a href={rulebookUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          className="mt-4 inline-flex items-center gap-2 rounded-sm text-sm font-medium underline underline-offset-4 hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
          data-testid="link-rulebook">
          View rulebook <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
        </a>
      )}
    </section>
  );
}
