import type { ComponentChildren } from "preact";

/** Long addresses wrap between their parts, not in the middle of a word. The
 * ending stays with the name before it. */
export function breakAtDots(text: string): ComponentChildren {
  const ending = text.lastIndexOf(".", text.lastIndexOf(".") - 1) + 1;
  return text.slice(0, ending).split(/(?<=\.)/).map((part) => (
    <>
      {part}
      <wbr />
    </>
  )).concat(<>{text.slice(ending)}</>);
}
