import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ModalManagerProvider } from "../ModalManager/ModalManager";
import { useConfirm } from "./ConfirmDialog";

const meta = {
  title: "Components/ConfirmDialog",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function OpenButton(props: {
  label: string;
  destructive?: boolean;
  confirmLabel?: string;
}) {
  const confirm = useConfirm();
  return (
    <button
      type="button"
      class="rounded border border-background-offset px-3 py-1.5 text-sm hover:bg-background-offset"
      onClick={() =>
        confirm({
          title: props.destructive ? "Delete project?" : "Reset to starter?",
          description: props.destructive ? (
            <>This permanently removes the project. There's no undo.</>
          ) : (
            <>Discards every edit and restores the starter files.</>
          ),
          confirmLabel: props.confirmLabel,
          destructive: props.destructive,
          onConfirm: () => {
            /* intentionally empty */
          },
        })
      }
    >
      {props.label}
    </button>
  );
}

export const Default: Story = {
  render: () => (
    <ModalManagerProvider>
      <div class="p-8">
        <OpenButton label="Open confirm" confirmLabel="Reset" />
      </div>
    </ModalManagerProvider>
  ),
};

export const Destructive: Story = {
  render: () => (
    <ModalManagerProvider>
      <div class="p-8">
        <OpenButton
          label="Open destructive confirm"
          destructive
          confirmLabel="Delete"
        />
      </div>
    </ModalManagerProvider>
  ),
};
