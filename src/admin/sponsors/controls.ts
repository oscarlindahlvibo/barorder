import type { FormEvent } from 'react';

export type Actions = {
  busy: boolean;
  canWrite: boolean;
  canEditWeb: boolean;
  canPublish: boolean;
  run: (work: () => Promise<void>, success?: string) => Promise<boolean>;
  refresh: () => void;
};

export function submitForm(
  event: FormEvent<HTMLFormElement>, actions: Actions, work: (form: FormData) => Promise<void>,
  success?: string, reset = false,
) {
  event.preventDefault();
  const element = event.currentTarget;
  const form = new FormData(element);
  void actions.run(() => work(form), success).then(saved => { if (saved && reset) element.reset(); });
}
