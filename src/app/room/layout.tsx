import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "게임 방 입장",
  description:
    "Devil's Hits Stay 실시간 멀티플레이어 카드 게임 방에 입장해 함께 플레이하세요. 《데블스 플랜 3》 비공식 팬메이드 게임입니다.",
  robots: {
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Devil's Hits Stay | 게임 방 초대",
    description:
      "친구와 함께 Devil's Hits Stay 한 판! 《데블스 플랜 3》 비공식 팬메이드 실시간 카드 게임입니다. (비영리·저작권 비주장)",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Devil's Hits Stay 게임 방 초대 썸네일",
      },
    ],
  },
};

export default function RoomLayout({ children }: LayoutProps<"/room">) {
  return children;
}
