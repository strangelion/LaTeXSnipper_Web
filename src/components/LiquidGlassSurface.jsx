export default function LiquidGlassSurface({
  as: Tag = 'div',
  className = '',
  thickness = 'floating',
  children,
  interactive = false,
  contentAs,
  composition,
  mergeGroup,
  mergeSmoothness,
  style,
  ...props
}) {
  // Phrasing-only hosts (button, a, summary, span) must not receive flow content inside.
  const ContentTag =
    contentAs ||
    (Tag === 'span' || Tag === 'button' || Tag === 'a' || Tag === 'summary' ? 'span' : 'div');

  return (
    <Tag
      className={`lg-surface lg-surface--${thickness} ${className}`.trim()}
      data-lg-interactive={interactive ? 'true' : undefined}
      data-lg-composition={composition}
      style={mergeGroup != null || mergeSmoothness != null ? {
        ...style,
        ...(mergeGroup != null ? { '--lg-merge-group': mergeGroup } : {}),
        ...(mergeSmoothness != null ? { '--lg-merge-smoothness': mergeSmoothness } : {}),
      } : style}
      {...props}
    >
      <span className="lg-backdrop" aria-hidden="true" />
      <span className="lg-optics" aria-hidden="true">
        <span className="lg-caustic" />
        <span className="lg-specular" />
        <span className="lg-rim" />
      </span>
      <ContentTag className="lg-content">{children}</ContentTag>
    </Tag>
  );
}
