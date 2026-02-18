import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const panelVariants = cva("border border-border", {
  variants: {
    variant: {
      default: "",
      active: "border-l-2 border-l-primary",
    },
  },
  defaultVariants: { variant: "default" },
});

function Panel({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof panelVariants>) {
  return (
    <div className={cn(panelVariants({ variant }), className)} {...props} />
  );
}

function PanelHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("border-b border-border px-3 py-1.5", className)}
      {...props}
    />
  );
}

function PanelBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("px-3 py-2", className)} {...props} />;
}

export { Panel, PanelHeader, PanelBody, panelVariants };
