import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** A labelled field that says what's wrong with it underneath. */
export function AuthField({
  id,
  label,
  aside,
  error,
  onChange,
  ...input
}: {
  id: string;
  label: string;
  /** A link beside the label. */
  aside?: React.ReactNode;
  error?: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<typeof Input>, "id" | "onChange">) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {aside}
      </div>
      <Input
        {...input}
        id={id}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
