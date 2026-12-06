/** Subscribe first: a delayed initial IPC reply must never overwrite a newer
 * live event. Ignore outstanding replies after React cleanup. */
export function subscribeWithInitialState<T>(
  load: () => Promise<T>, subscribe: (listener: (value: T) => void) => () => void,
  onInitial: (value: T) => void, onUpdate: (value: T) => void,
  onError: (error: unknown) => void = () => {}
): () => void {
  let active = true;
  let receivedUpdate = false;
  const unsubscribe = subscribe(value => {
    if (!active) return;
    receivedUpdate = true;
    onUpdate(value);
  });
  void Promise.resolve().then(load).then(value => {
    if (active && !receivedUpdate) onInitial(value);
  }).catch(error => { if (active && !receivedUpdate) onError(error); });
  return () => { if (active) { active = false; unsubscribe(); } };
}
