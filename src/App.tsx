import { Check, ChevronRight, Clipboard, Gift, Loader2, RefreshCw, Send, Share2, Sparkles, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { activityConfig, getSourceLabel } from "./activityConfig";
import { clearShareState, createClaimCode, loadSavedShareState, saveShareState } from "./localState";
import { mockAssets, selectAsset } from "./mockAssets";
import { CopyPublisher, DeeplinkPublisher, MockPublisher, NativeSharePublisher } from "./publishers";
import { generateShareDraft } from "./qwen";
import type { AppStep, MockAsset, ShareDraft } from "./types";

const progressSteps = ["分析活动入口", "生成小红书标题", "匹配分享素材", "整理发布草稿"];

function isWechatBrowser() {
  return /MicroMessenger/i.test(navigator.userAgent);
}

function isAndroidBrowser() {
  return /Android/i.test(navigator.userAgent);
}

function useCampaign() {
  return useMemo(() => {
    const search = new URLSearchParams(window.location.search);
    return {
      source: search.get("source") || "nfc",
      campaign: search.get("campaign") || "huizhi-share",
    };
  }, []);
}

function formatCopy(draft: ShareDraft) {
  return `${draft.title}\n\n${draft.body}\n\n${draft.tags.map((tag) => `#${tag}`).join(" ")}`;
}

export default function App() {
  const campaign = useCampaign();
  const isWechat = useMemo(() => isWechatBrowser(), []);
  const isAndroid = useMemo(() => isAndroidBrowser(), []);
  const savedState = useMemo(() => loadSavedShareState(), []);
  const [step, setStep] = useState<AppStep>(savedState.draft ? "result" : "intro");
  const [draft, setDraft] = useState<ShareDraft | null>(savedState.draft);
  const [asset, setAsset] = useState<MockAsset>(savedState.asset || mockAssets[0]);
  const [assetCursor, setAssetCursor] = useState(0);
  const [loadingIndex, setLoadingIndex] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [published, setPublished] = useState(Boolean(savedState.claimCode));
  const [publishMessage, setPublishMessage] = useState("");
  const [claimCode, setClaimCode] = useState(savedState.claimCode);
  const [publishedAt, setPublishedAt] = useState(savedState.publishedAt);

  async function handleGenerate() {
    setStep("generating");
    setError("");
    setCopied(false);
    setLoadingIndex(0);

    const timer = window.setInterval(() => {
      setLoadingIndex((index) => Math.min(index + 1, progressSteps.length - 1));
    }, 520);

    try {
      const generated = await generateShareDraft(campaign);
      const selected = selectAsset(generated, 0);
      setDraft(generated);
      setAsset(selected);
      setAssetCursor(0);
      setClaimCode("");
      setPublishedAt("");
      setPublished(false);
      saveShareState({ draft: generated, asset: selected, claimCode: "", publishedAt: "" });
      window.setTimeout(() => setStep("result"), 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败，请稍后重试");
    } finally {
      window.clearInterval(timer);
    }
  }

  async function copyDraft() {
    if (!draft) return;
    const publisher = new CopyPublisher();
    const result = await publisher.publish({
      title: draft.title,
      body: draft.body,
      tags: draft.tags,
      assets: [asset.url],
    });
    setCopied(result.success);
  }

  function switchAsset() {
    if (!draft) return;
    const nextCursor = assetCursor + 1;
    const nextAsset = selectAsset(draft, nextCursor);
    setAsset(nextAsset);
    setAssetCursor(nextCursor);
    saveShareState({ draft, asset: nextAsset });
  }

  async function nativeShareToRedbook() {
    if (!draft) return;
    setPublishMessage("");

    const payload = {
      title: draft.title,
      body: draft.body,
      tags: draft.tags,
      assets: [asset.url],
    };

    try {
      const result = await new NativeSharePublisher().publish(payload);

      if (!result.success) {
        await new CopyPublisher().publish(payload);
        const deeplinkResult = await new DeeplinkPublisher().publish(payload);
        setCopied(true);
        setPublishMessage(deeplinkResult.success ? "文案已复制，正在打开小红书。" : "文案已复制，请用浏览器打开后继续。");
        return;
      }

      setPublishMessage(result.message || "已调起系统分享");
    } catch (err) {
      await new CopyPublisher().publish(payload);
      const deeplinkResult = await new DeeplinkPublisher().publish(payload);
      setCopied(true);
      setPublishMessage(deeplinkResult.success ? "文案已复制，正在打开小红书。" : "文案已复制，请用浏览器打开后继续。");
    }
  }

  async function openRedbook() {
    if (!draft) return;
    await copyDraft();
    await new DeeplinkPublisher().publish({
      title: draft.title,
      body: draft.body,
      tags: draft.tags,
      assets: [asset.url],
    });
  }

  async function recommendedPublish() {
    if (!draft) return;

    if (isAndroid) {
      await openRedbook();
      return;
    }

    await nativeShareToRedbook();
  }

  async function finishPublish() {
    setPublished(false);
    const result = await new MockPublisher().publish({
      title: draft?.title || "",
      body: draft?.body || "",
      tags: draft?.tags || [],
      assets: [asset.url],
    });
    const nextClaimCode = createClaimCode(campaign.source);
    const nextPublishedAt = new Date().toLocaleString("zh-CN", { hour12: false });
    setClaimCode(nextClaimCode);
    setPublishedAt(nextPublishedAt);
    setPublished(result.success);
    saveShareState({ draft, asset, claimCode: nextClaimCode, publishedAt: nextPublishedAt });
    setStep("reward");
  }

  function restartActivity() {
    clearShareState();
    setDraft(null);
    setAsset(mockAssets[0]);
    setAssetCursor(0);
    setCopied(false);
    setPublished(false);
    setClaimCode("");
    setPublishedAt("");
    setPublishMessage("");
    setStep("intro");
  }

  return (
    <main className="app-shell">
      <div className="phone-frame">
        <header className="topbar">
          <div>
            <span className="eyebrow">深圳汇职驾校</span>
            <strong>小红书分享活动</strong>
          </div>
          <div className="source-pill">{getSourceLabel(campaign.source)}</div>
        </header>

        {step === "intro" && (
          <section className="screen intro-screen">
            <div className="hero-media">
              <img src="/mock-assets/activity-poster.svg" alt="深圳汇职驾校活动主视觉" />
              <div className="hero-badge">
                <Sparkles size={16} />
                AI 自动生成
              </div>
            </div>

            <div className="hero-copy">
              <h1>{activityConfig.heroTitle}</h1>
              <p>{activityConfig.heroDescription}</p>
            </div>

            <div className="benefit-grid">
              <div>
                <strong>少操作</strong>
                <span>一键生成草稿</span>
              </div>
              <div>
                <strong>像真人</strong>
                <span>真实学员口吻</span>
              </div>
              <div>
                <strong>有奖励</strong>
                <span>发布后到店领取</span>
              </div>
            </div>

            <div className="info-panel">
              <div className="panel-title">参与流程</div>
              {activityConfig.steps.map((item, index) => (
                <div className="info-row" key={item}>
                  <span>{index + 1}</span>
                  {item}
                </div>
              ))}
            </div>

            <div className="rule-panel">
              <div className="panel-title">活动规则</div>
              {activityConfig.rules.map((item) => (
                <p key={item}>{item}</p>
              ))}
            </div>
          </section>
        )}

        {step === "generating" && (
          <section className="screen generating-screen">
            <div className="orbital-loader">
              <Loader2 size={44} />
            </div>
            <h2>正在准备你的分享草稿</h2>
            <p>通义千问正在结合深圳本地学车场景生成内容。</p>

            <div className="progress-card">
              {progressSteps.map((item, index) => (
                <div className={`progress-row ${index <= loadingIndex ? "active" : ""}`} key={item}>
                  <span>{index < loadingIndex ? <Check size={15} /> : index + 1}</span>
                  {item}
                </div>
              ))}
            </div>

            {error && (
              <div className="error-box">
                <strong>生成遇到问题</strong>
                <span>{error}</span>
                <button onClick={handleGenerate}>重新生成</button>
              </div>
            )}
          </section>
        )}

        {step === "result" && draft && (
          <section className="screen result-screen">
            <div className="preview-card">
              <img src={asset.url} alt={asset.title} />
              <div className="asset-caption">
                <span>{asset.title}</span>
                <button onClick={switchAsset}>
                  <RefreshCw size={15} />
                  换一组
                </button>
              </div>
            </div>

            <article className="draft-card">
              <span className="eyebrow">生成结果</span>
              <h2>{draft.title}</h2>
              <p>{draft.body}</p>
              <div className="tag-list">
                {draft.tags.map((tag) => (
                  <span key={tag}>#{tag}</span>
                ))}
              </div>
              <div className="draft-meta">
                <span>{activityConfig.brandName}</span>
                <span>{asset.tone}</span>
              </div>
            </article>

            <div className="action-row">
              <button className="secondary-button" onClick={copyDraft}>
                <Clipboard size={18} />
                {copied ? "已复制" : "复制文案"}
              </button>
              <button className="secondary-button" onClick={handleGenerate}>
                <Wand2 size={18} />
                重新生成
              </button>
            </div>
          </section>
        )}

        {step === "publish" && draft && (
          <section className="screen publish-screen">
            <div className="publish-hero">
              {isAndroid ? <Send size={30} /> : <Share2 size={30} />}
              <h2>{isAndroid ? "安卓打开小红书相册" : "手机端一键分享到小红书"}</h2>
              <p>{isAndroid ? "安卓会先尝试把文案直接分享到小红书；如果小红书不接收，会自动打开相册发布入口，并保留已复制文案。" : "iPhone 会优先调起系统分享；若失败，会自动复制文案并尝试打开小红书 App 发布入口。"}</p>
            </div>

            <div className="publish-steps">
              <button className="recommended-step" onClick={recommendedPublish}>
                {isAndroid ? <Send size={20} /> : <Share2 size={20} />}
                <span>{isAndroid ? "安卓分享文案到小红书" : "手机一键分享到小红书"}</span>
                <ChevronRight size={18} />
              </button>
              {isWechat && (
                <div className="wechat-note">
                  <span>当前在微信内打开</span>
                  <strong>点右上角 ... 选择在浏览器中打开</strong>
                </div>
              )}
              <button onClick={copyDraft}>
                <Clipboard size={20} />
                <span>{copied ? "文案已复制" : "复制小红书文案"}</span>
                <ChevronRight size={18} />
              </button>
              <button onClick={() => window.open(asset.url, "_blank", "noopener,noreferrer")}>
                <Sparkles size={20} />
                <span>查看匹配素材</span>
                <ChevronRight size={18} />
              </button>
              <button onClick={openRedbook}>
                <Send size={20} />
                <span>打开小红书 App 发布入口</span>
                <ChevronRight size={18} />
              </button>
            </div>

            {publishMessage && <div className="publish-message">{publishMessage}</div>}

            <button className="done-button" onClick={finishPublish}>我已发布，领取奖励</button>
          </section>
        )}

        {step === "reward" && (
          <section className="screen reward-screen">
            <div className="reward-card">
              <div className="reward-icon">
                <Gift size={42} />
              </div>
              <span className="eyebrow">{published ? "发布完成" : "活动奖励"}</span>
              <h2>{activityConfig.contactHint}</h2>
              <p>{activityConfig.rewardDescription}感谢你分享深圳汇职驾校的学车体验。</p>
              <div className="reward-code">{claimCode || `HZ-${new Date().getFullYear()}-${campaign.source.toUpperCase()}`}</div>
              <div className="reward-detail">
                <span>入口：{getSourceLabel(campaign.source)}</span>
                <span>时间：{publishedAt || "待确认"}</span>
                <span>状态：{published ? "待工作人员核销" : "待发布确认"}</span>
              </div>
            </div>
          </section>
        )}

        <footer className="bottom-cta">
          {step === "intro" && (
            <button className="primary-button" onClick={handleGenerate}>
              立即发布
              <ChevronRight size={20} />
            </button>
          )}
          {step === "result" && (
            <button className="primary-button" onClick={() => setStep("publish")}>
              打开发布界面
              <ChevronRight size={20} />
            </button>
          )}
          {step === "reward" && (
            <button className="primary-button" onClick={restartActivity}>
              重新开始
              <ChevronRight size={20} />
            </button>
          )}
        </footer>
      </div>

      <aside className="desktop-note">
        <strong>Mobile Web App Preview</strong>
        <span>请使用手机尺寸查看最佳体验。</span>
        <textarea readOnly value={draft ? formatCopy(draft) : "生成后这里会同步展示可复制文案。"} />
      </aside>
    </main>
  );
}
