const word = ['doc', 'docm', 'docx', 'docxf', 'dot', 'dotm', 'dotx', 'epub', 'fodt', 'fb2', 'htm', 'html', 'mht', 'odt', 'oform', 'ott', 'oxps', 'pdf', 'rtf', 'txt', 'djvu', 'xml', 'xps'];
const cell = ['csv', 'fods', 'ods', 'ots', 'xls', 'xlsb', 'xlsm', 'xlsx', 'xlt', 'xltm', 'xltx'];
const slide = ['fodp', 'odp', 'otp', 'pot', 'potm', 'potx', 'pps', 'ppsm', 'ppsx', 'ppt', 'pptm', 'pptx'];
const image = ["jpeg", "png", "gif", "bmp", "jpg"];
const video = ["mp4", "webm", "ogv", "mov", "m4v", "3gp", "avi", "flv", "rmvb", "mpeg", "wmv", "asf", "asx", "rm", "mpg", "mpe", "mkv"];

/**
 * 根据文件类型判断文件是不是office类型
 * @param fileType 文件类型
 */
export const isOffice = (fileType: string) => {
    return word.includes(fileType) || slide.includes(fileType) || cell.includes(fileType);
}
/**
 * 根据文件类型判断文件是不是图片类型
 * @param fileType 文件类型
 */
export const isImage = (fileType: string) => {
    return image.includes(fileType);
}
/**
 * 根据文件类型判断文件是不是视频类型
 * @param fileType 文件类型
 */
export const isVideo = (fileType: string) => {
    return video.includes(fileType);
}
/**
 * 根据文件类型判断文件是不是pdf
 * @param fileType 文件类型
 */
export const isPdf = (fileType: string) => {
    return fileType === 'pdf';
}

/**
 * 统一预览分类：
 * image/pdf/video 浏览器内联预览；office 走 OnlyOffice；download 仅下载兜底
 */
export type PreviewCategory = 'image' | 'pdf' | 'video' | 'office' | 'download';
/**
 * 根据文件后缀获取统一预览分类。
 * 注意：pdf 虽然在 office 的 word 列表中，但优先归为单独的 'pdf' 分类以走浏览器内联。
 * @param fileType 文件后缀（不含点），大小写不敏感
 */
export const getPreviewCategory = (fileType?: string): PreviewCategory => {
    const t = (fileType || '').toLowerCase();
    if (isImage(t)) return 'image';
    if (isPdf(t)) return 'pdf';
    if (isVideo(t)) return 'video';
    if (isOffice(t)) return 'office';
    return 'download';
}