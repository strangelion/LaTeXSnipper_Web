import styles from './Scenes.module.css';
import LiquidGlassSurface from '../LiquidGlassSurface';
import AmbientParticles from '../../p5/AmbientParticles';
import useSiteGlassScene from '../../hooks/useSiteGlassScene';

export default function FinalCta() {
  const { hostRef, backdropFrame } = useSiteGlassScene('cta');
  return (
    <section
      className={`${styles.scene} ${styles.ctaScene}`}
      aria-labelledby="final-cta-title"
    >
      <AmbientParticles className={styles.ctaBackdrop} onBackdropFrame={backdropFrame} />
      <div ref={hostRef} className={`${styles.container} site-glass-scene`}>
        <LiquidGlassSurface className={`${styles.ctaPanel} site-glass-cta-panel`} thickness="panel" composition="stack" data-lg-gpu-role="cta">
          <div className={styles.ctaCopy} data-reveal="blur">
            <span className={styles.eyebrow}>立即开始</span>
            <h2 id="final-cta-title">
              你的数学，<span className="cjk-word">进入</span>你的工作流。
            </h2>
            <p>从本地优先的数学识别出发，自由延伸至 Desktop、Office、Mobile、Obsidian 与浏览器工作区。</p>
          </div>
          <div className={styles.ctaActionGroup} data-reveal="scale">
            <div className={styles.ctaActions}>
              <LiquidGlassSurface as="a" contentAs="span" thickness="control" composition="overlay" interactive data-lg-inset data-lg-action="primary" href="/download.html">下载 LaTeXSnipper</LiquidGlassSurface>
              <LiquidGlassSurface as="a" contentAs="span" thickness="control" composition="overlay" interactive data-lg-inset href="/ocr.html">在线识别</LiquidGlassSurface>
            </div>
            <div className={styles.ctaAuxLinks} aria-label="其他入口">
              <a href="/remote.html">远程连接</a>
              <span aria-hidden="true">·</span>
              <a href="/user_manual.html">用户手册</a>
              <span aria-hidden="true">·</span>
              <a
                href="https://github.com/SakuraMathcraft/LaTeXSnipper"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub
              </a>
            </div>
          </div>
        </LiquidGlassSurface>
      </div>
    </section>
  );
}
