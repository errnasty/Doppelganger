import { SETTINGS, type SettingId } from "./catalog";

/** A setting's name and note, with its control beside them, or under them on a phone. */
export function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-4">
      <div className="min-w-0 flex-1 basis-48">
        <h3 className="text-sm font-medium">{title}</h3>
        {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** One setting from the catalogue. `wide` puts its control on a line of its own. */
export function Setting({ id, wide, children }: { id: SettingId; wide?: boolean; children: React.ReactNode }) {
  const { title, desc }: { title: string; desc?: string } = SETTINGS[id];
  if (!wide) {
    return (
      <Row title={title} desc={desc}>
        {children}
      </Row>
    );
  }
  return (
    <div className="flex flex-col gap-3 py-4">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        {desc && <p className="mt-0.5 text-xs text-muted-foreground">{desc}</p>}
      </div>
      {children}
    </div>
  );
}
