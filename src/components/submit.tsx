"use client";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

export function Submit({ children, variant }: { children: React.ReactNode; variant?: "default" | "outline" | "destructive" | "secondary" }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant={variant} disabled={pending}>{pending ? "Speichern …" : children}</Button>;
}
