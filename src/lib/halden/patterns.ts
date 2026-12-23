const DELETED_NOTICE = [
  /this message was deleted/i,
  /message was deleted/i,
  /deleted this message/i,
  /you deleted this message/i,
  /message deleted/i,
  /mensaje eliminado/i,
  /elimin[oó] este mensaje/i,
  /mensagem (apagada|eliminada)/i,
  /message supprim/i,
  /a supprim[ée]e? ce message/i,
  /nachricht (wurde )?gel[oö]scht/i,
  /bu mesaj(ı)? silindi/i,
  /mesajı sildi/i,
  /تم حذف/,
  /حذف هذه الرسالة/,
  /یہ پیغام حذف/,
  /پیغام حذف کر/,
  /यह संदेश हटा/,
  /मिटा दिया/,
  /此消息已删除/,
  /已删除此消息/,
  /メッセージが削除/,
  /메시지가 삭제/,
];

export function isDeletedNotice(text: string): boolean {
  const cleaned = text.replace(/[\u200e\u200f]/g, "").trim();
  if (!cleaned) return false;
  return DELETED_NOTICE.some((pattern) => pattern.test(cleaned));
}
