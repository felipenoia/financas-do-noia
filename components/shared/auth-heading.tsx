type AuthHeadingProps = { title: string; description: string };

export function AuthHeading({ title, description }: AuthHeadingProps) {
  return (
    <div className="mb-6">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
