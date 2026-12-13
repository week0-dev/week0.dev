import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { ReloadIcon } from "@week0/icons/ReloadIcon";
import { ExportIcon } from "@week0/icons/ExportIcon";
import { DeleteIcon } from "@week0/icons/DeleteIcon";
import { ActionsMenu } from "./ActionsMenu";

const meta = {
  title: "Components/ActionsMenu",
  component: ActionsMenu,
} satisfies Meta<typeof ActionsMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    label: "More actions",
    items: [
      { id: "reset", label: "Reset to starter", run: () => {} },
      { id: "export", label: "Export", run: () => {} },
    ],
  },
};

export const WithIcons: Story = {
  args: {
    label: "Editor actions",
    items: [
      {
        id: "reset",
        label: "Reset to starter",
        icon: <ReloadIcon />,
        run: () => {},
      },
      {
        id: "export",
        label: "Export",
        icon: <ExportIcon />,
        run: () => {},
      },
      {
        id: "delete",
        label: "Delete project",
        icon: <DeleteIcon />,
        run: () => {},
      },
    ],
  },
};

export const WithDisabledItem: Story = {
  args: {
    label: "More",
    items: [
      { id: "a", label: "Available action", run: () => {} },
      { id: "b", label: "Not yet implemented", disabled: true, run: () => {} },
    ],
  },
};
