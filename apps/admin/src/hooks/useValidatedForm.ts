import { useCallback, useState } from 'react';

export type FieldValidationRule = {
  key: string;
  value: string;
  message: string;
  test?: (value: string) => boolean;
};

export function useValidatedForm() {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormErrorState] = useState<string | null>(null);
  const [highlightFields, setHighlightFields] = useState<Set<string>>(new Set());
  const [shake, setShake] = useState<Record<string, number>>({});

  const bumpShake = useCallback((fields: string[]) => {
    setShake((prev) => {
      const next = { ...prev };
      for (const field of fields) {
        next[field] = (prev[field] ?? 0) + 1;
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setFieldErrors({});
    setFormErrorState(null);
    setHighlightFields(new Set());
  }, []);

  const clearField = useCallback((field: string) => {
    setFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setHighlightFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  }, []);

  const clearFormError = useCallback(() => {
    setFormErrorState(null);
    setHighlightFields(new Set());
  }, []);

  const applyFieldErrors = useCallback(
    (errors: Record<string, string>) => {
      const fields = Object.keys(errors);
      setFormErrorState(null);
      setHighlightFields(new Set());
      setFieldErrors(errors);
      bumpShake(fields);
    },
    [bumpShake],
  );

  /** Server / auth errors — banner at top of form, optional field highlight (no inline message). */
  const setFormError = useCallback(
    (message: string, fields: string[] = []) => {
      setFormErrorState(message);
      setFieldErrors({});
      setHighlightFields(new Set(fields));
      if (fields.length > 0) bumpShake(fields);
    },
    [bumpShake],
  );

  const isHighlighted = useCallback(
    (field: string) => field in fieldErrors || highlightFields.has(field),
    [fieldErrors, highlightFields],
  );

  const isInvalid = useCallback((field: string) => field in fieldErrors, [fieldErrors]);

  const fieldError = useCallback((field: string) => fieldErrors[field] ?? null, [fieldErrors]);

  const shakeKey = useCallback((field: string) => shake[field] ?? 0, [shake]);

  const validateFields = useCallback(
    (rules: FieldValidationRule[]) => {
      const errors: Record<string, string> = {};
      for (const rule of rules) {
        const ok = rule.test ? rule.test(rule.value) : Boolean(rule.value.trim());
        if (!ok) errors[rule.key] = rule.message;
      }
      if (Object.keys(errors).length > 0) {
        applyFieldErrors(errors);
        return false;
      }
      return true;
    },
    [applyFieldErrors],
  );

  return {
    formError,
    applyFieldErrors,
    setFormError,
    validateFields,
    isHighlighted,
    isInvalid,
    fieldError,
    shakeKey,
    clear,
    clearField,
    clearFormError,
  };
}
