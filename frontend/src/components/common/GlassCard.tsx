import { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../utils/cn";

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  raised?: boolean;
}

export function GlassCard({ children, className, raised, ...rest }: GlassCardProps) {
  return (
    <div className={cn(raised ? "glass-panel-raised" : "glass-panel", className)} {...rest}>
      {children}
    </div>
  );
}
