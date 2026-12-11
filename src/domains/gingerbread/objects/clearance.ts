/**
 * Avståndet som gäller överallt i pepparkakshuset (ägarens val, förut 10 mm):
 * hel vägg eller helt tak runt fönster, dörrar, takkupor och skorstenar, och
 * kanten som står kvar runt hålet där en takkupa möter huset. Man avgör själv
 * hur nära som är rimligt. Hålet där en tillbyggnad möter huset har en egen,
 * större kant (`OPENING_INSET_MM`).
 */
export const CLEARANCE_MM = 5;

/**
 * Avståndet som ett nytt fönster, en ny dörr eller ett nytt takfönster om
 * möjligt hamnar från det som redan finns på samma vägg eller takfall, t.ex.
 * ett fönster bredvid en dörr (ägarens önskan). Ryms det bara närmare gäller
 * `CLEARANCE_MM`.
 */
export const PROPOSAL_SPACING_MM = 10;
