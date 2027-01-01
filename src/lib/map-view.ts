import type { MapSettings } from "./types";

export type MapView = "canvas" | "3d" | "list";
/** A narrow screen, or a touch screen too short for the canvas (a phone on its side). */
export const PHONE = "(max-width: 639px), (max-height: 480px) and (pointer: coarse)";
/** Phones open as a list until someone picks the canvas on a phone. Bigger screens open the canvas. */
export const mapView = (s: MapSettings, phone: boolean): MapView => (phone ? s.phoneView ?? "list" : s.view ?? "canvas");
export const chooseView = (view: MapView, phone: boolean): Partial<MapSettings> => (phone ? { phoneView: view } : { view });
