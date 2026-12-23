import { Component, type ComponentChildren } from 'preact';

interface Props {
  /** What is shown. When this changes, it is tried again. */
  at: string;
  children: ComponentChildren;
}

/** One picture that cannot be drawn may not take the rest of the screen with it: the room would look at a blank page until the end. */
export class Safe extends Component<Props, { failed: string | null }> {
  override state = { failed: null };

  override componentDidCatch(error: unknown): void {
    console.error(error);
    this.setState({ failed: this.props.at });
  }

  override render({ at, children }: Props, { failed }: { failed: string | null }) {
    return failed === at ? null : children;
  }
}
