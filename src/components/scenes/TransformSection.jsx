import { useState } from 'react';
import { conversionFormats } from '../../data/landingScenes';
import SemanticGraph from '../../three/SemanticGraph';
import LiquidGlassSurface from '../LiquidGlassSurface';
import styles from './Scenes.module.css';

export default function TransformSection() {
  const [selectedFormatId, setSelectedFormatId] = useState('latex');
  const [copyStatus, setCopyStatus] = useState('');
  const selectedFormat = conversionFormats.find(
    (format) => format.id === selectedFormatId,
  ) || conversionFormats[0];

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard) {
        throw new Error('Clipboard API is unavailable.');
      }
      await navigator.clipboard.writeText(selectedFormat.code);
      setCopyStatus(`${selectedFormat.label} 示例已复制。`);
    } catch {
      setCopyStatus('浏览器未允许复制。请选中代码后手动复制。');
    }
  };

  return (
    <section
      id="transform"
      className={`${styles.scene} ${styles.sceneAlt}`}
      aria-labelledby="transform-title"
    >
      <div className={styles.container}>
        <header className={styles.heading} data-reveal="blur">
          <span className={styles.eyebrow}>04 · 多格式转换</span>
          <h2 id="transform-title">一种数学结构，多种表达方式。</h2>
          <p>Core 3 支持 19 种输入与 14 种输出（含 AsciiMath / UnicodeMath），Desktop 内置 20 种导出直通论文与 Office 工作流。</p>
        </header>
        <LiquidGlassSurface
          className={styles.formatTabs}
          thickness="control"
          interactive
          data-reveal="fade"
          role="tablist"
          aria-label="选择格式示例"
        >
          {conversionFormats.map((format) => (
            <button
              className={styles.formatButton}
              id={`format-tab-${format.id}`}
              key={format.id}
              type="button"
              role="tab"
              aria-selected={format.id === selectedFormat.id}
              aria-controls="format-code-panel"
              onClick={() => {
                setSelectedFormatId(format.id);
                setCopyStatus('');
              }}
            >
              {format.label}
            </button>
          ))}
        </LiquidGlassSurface>
        <div className={styles.transformLayout} data-reveal="scale">
          <SemanticGraph
            variant="conversion"
            activeId={selectedFormat.id}
            onSelect={(formatId) => {
              setSelectedFormatId(formatId);
              setCopyStatus('');
            }}
          />
          <LiquidGlassSurface
            className={styles.conversionPanel}
            thickness="panel"
            id="format-code-panel"
            role="tabpanel"
            aria-labelledby={`format-tab-${selectedFormat.id}`}
          >
            <span className={styles.conversionLabel}>格式输出示例</span>
            <h3>{selectedFormat.label}</h3>
            <p>{selectedFormat.description}</p>
            <code className={styles.codeBlock}>{selectedFormat.code}</code>
            <div className={styles.copyRow}>
              <LiquidGlassSurface
                as="button"
                contentAs="span"
                thickness="control"
                interactive
                data-lg-inset
                data-lg-action="primary"
                className={styles.copyButton}
                type="button"
                onClick={handleCopy}
              >
                复制示例
              </LiquidGlassSurface>
              <p className={styles.copyStatus} aria-live="polite">{copyStatus}</p>
            </div>
          </LiquidGlassSurface>
        </div>
        <p className={styles.illustrativeNote}>示例展示同一表达式的常见输出，实际转换能力以 Core 与 Desktop 运行时为准。</p>
      </div>
    </section>
  );
}
