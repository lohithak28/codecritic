import * as React from "react";
import { cn } from "@/lib/utils";

interface CodeBlockProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: "default" | "review" | "security" | "quality";
}

const CodeBlock = React.forwardRef<HTMLDivElement, CodeBlockProps>(
  ({ className, children, variant = "default", ...props }, ref) => {
    const variantStyles = {
      default: "bg-muted border-border",
      review: "bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200",
      security: "bg-gradient-to-br from-green-50 to-emerald-50 border-green-200",
      quality: "bg-gradient-to-br from-purple-50 to-violet-50 border-purple-200",
    };

    return (
      <div
        ref={ref}
        className={cn(
          "relative rounded-lg border p-4 font-mono text-sm",
          "shadow-card",
          variantStyles[variant],
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);

CodeBlock.displayName = "CodeBlock";

export { CodeBlock };