"use client";

import { createContext, useContext } from "react";
import type { DateFmt, DateOpts, TimeFmt } from "./labels";

const Ctx = createContext<DateOpts>({});

/** Hands the person's date and time format to client components (the alert bell). */
export function PrefsProvider({ date, time, children }: { date: DateFmt; time: TimeFmt; children: React.ReactNode }) {
  return <Ctx.Provider value={{ date, time }}>{children}</Ctx.Provider>;
}

export const useDateOpts = () => useContext(Ctx);
