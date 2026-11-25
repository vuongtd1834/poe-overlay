import { Component, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

interface BoundaryProps {
  children: ReactNode;
  message: string;
  resetKey?: unknown;
}
interface BoundaryState {
  failed: boolean;
  key: unknown;
}

/** Catches render crashes caused by unexpected parsed-item shapes. */
class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(p: BoundaryProps, s: BoundaryState) {
    return p.resetKey !== s.key ? { failed: false, key: p.resetKey } : null;
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="banner banner-error" role="alert">
          {this.props.message}
        </div>
      );
    }
    return this.props.children;
  }
}

/** `resetKey` changes (new item) clear a previous failure. */
export function RenderErrorBoundary({
  children,
  resetKey,
}: {
  children: ReactNode;
  resetKey?: unknown;
}) {
  const { t } = useTranslation();
  return (
    <Boundary message={t("error.render")} resetKey={resetKey}>
      {children}
    </Boundary>
  );
}
