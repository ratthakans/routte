import { createContext } from 'react';

// The shell renders an empty slot in the page header; pages fill it through <PageActions>.
export const ActionsSlotContext = createContext<HTMLElement | null>(null);
