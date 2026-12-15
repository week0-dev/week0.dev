import { For } from "solid-js";
import source from "./LoremIpsum.md?raw";

const PARAGRAPHS = source
  .split(/\n\n/)
  .map((p) => p.trim())
  .filter((p) => p && !p.startsWith("<!--"));

export function LoremIpsum(props: { paragraphs?: number }) {
  const min_count = PARAGRAPHS.length;
  const count = () =>
    props.paragraphs ? Math.min(props.paragraphs, min_count) : min_count;

  return (
    <>
      <p>
        This content has yet to be filled out. For the time being, we will use{" "}
        <a
          href="https://www.lipsum.com/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Lorem Ipsum
        </a>
        .
      </p>
      <For each={PARAGRAPHS.slice(0, count())}>{(p) => <p>{p}</p>}</For>
    </>
  );
}
