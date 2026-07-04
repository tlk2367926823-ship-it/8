export const activityConfig = {
  brandName: "深圳汇职驾校",
  activityName: "小红书分享活动",
  heroTitle: "1分钟生成你的学车分享",
  heroDescription: "系统会自动写好小红书标题、正文和标签，并匹配活动素材。你只需要确认、复制、去发布。",
  rewardTitle: "发布成功后领取专属奖励",
  rewardDescription: "工作人员确认发布内容后，将为你登记活动奖励。",
  contactHint: "请向前台或教练出示此页面",
  steps: [
    "生成小红书分享草稿",
    "选择素材并发布笔记",
    "出示发布记录领取奖励",
  ],
  rules: [
    "发布内容需与深圳汇职驾校活动相关",
    "请保留笔记发布成功页面用于现场核销",
    "每位用户同一活动仅限领取一次奖励",
  ],
};

export function getSourceLabel(source: string) {
  if (source === "qrcode") return "扫码进入";
  if (source === "nfc") return "NFC碰一碰";
  return "活动入口";
}
