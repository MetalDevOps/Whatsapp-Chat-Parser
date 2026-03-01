import { useState, useCallback } from 'react';

export type PanelType = 'media' | 'starred' | 'timeline' | null;

export function usePanelState() {
  const [activePanel, setActivePanel] = useState<PanelType>(null);

  const openPanel = useCallback((panel: PanelType) => {
    setActivePanel(panel);
  }, []);

  const closePanel = useCallback(() => {
    setActivePanel(null);
  }, []);

  const togglePanel = useCallback((panel: Exclude<PanelType, null>) => {
    setActivePanel((prev) => (prev === panel ? null : panel));
  }, []);

  return { activePanel, openPanel, closePanel, togglePanel };
}
