import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

function Dialog(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />;
}

function DialogPortal(props: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal {...props} />;
}

function DialogOverlay({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      className={cn('fixed inset-0 z-50 bg-black/35 motion-overlay', className)}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content>) {
  const isPanel = String(className).includes('motion-panel');

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        className={cn(
          isPanel
            ? 'bg-surface-elevated'
            : 'fixed left-1/2 top-1/2 z-50 grid w-full max-w-lg max-h-[90vh] motion-dialog gap-4 overflow-y-auto rounded-[var(--radius-card)] border border-border bg-surface-elevated p-6',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('flex flex-col gap-1.5 text-left', className)} {...props} />;
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('text-lg font-semibold text-text', className)} {...props} />;
}

function DialogClose({
  className,
  'aria-label': ariaLabel,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return (
    <DialogPrimitive.Close
      className={cn(
        'inline-flex min-h-[var(--spacing-touch)] items-center justify-center rounded-md px-3 text-sm text-muted-foreground motion-press hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        className,
      )}
      aria-label={ariaLabel}
      {...props}
    >
      <X className="size-4" aria-hidden />
      {ariaLabel ? null : (
        <span className="sr-only">{typeof children === 'string' ? children : 'Close'}</span>
      )}
    </DialogPrimitive.Close>
  );
}

export { Dialog, DialogClose, DialogContent, DialogHeader, DialogOverlay, DialogPortal, DialogTitle };
