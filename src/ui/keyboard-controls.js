const NATIVE_ACTIVATION_TARGETS = 'button, a[href], input, textarea, select, [role="button"], [role="link"], [contenteditable]:not([contenteditable="false"])';

export function shouldDeferActivationToNativeControl(target) {
  return Boolean(target?.closest?.(NATIVE_ACTIVATION_TARGETS));
}
