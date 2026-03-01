export function DateSeparator({ date }: { date: string }) {
  try {
    const d = new Date(date);
    const formatted = d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    return <div className="system-msg sticky-date">{formatted}</div>;
  } catch {
    return <div className="system-msg sticky-date">{date}</div>;
  }
}
