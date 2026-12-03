import { useEffect, useRef } from 'react';

type Nav = { addListener: (event: 'beforeRemove', listener: () => void) => () => void };

/**
 * A template created from the "+" button only really exists once it has something in it: if
 * the editor is left while it is still empty, it is deleted again so the list never shows a
 * blank entry (and the cycle never suggests one).
 */
export function useDiscardIfEmpty(navigation: Nav, enabled: boolean, isEmpty: boolean, discard: () => void) {
  const emptyRef = useRef(isEmpty);
  emptyRef.current = isEmpty;
  const discardRef = useRef(discard);
  discardRef.current = discard;
  useEffect(() => {
    if (!enabled) return;
    return navigation.addListener('beforeRemove', () => {
      if (emptyRef.current) discardRef.current();
    });
  }, [navigation, enabled]);
}
