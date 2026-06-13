const word = ['doc', 'docm', 'docx', 'docxf', 'dot', 'dotm', 'dotx', 'epub', 'fodt', 'fb2', 'htm', 'html', 'mht', 'odt', 'oform', 'ott', 'oxps', 'pdf', 'rtf', 'txt', 'djvu', 'xml', 'xps'];
const cell = ['csv', 'fods', 'ods', 'ots', 'xls', 'xlsb', 'xlsm', 'xlsx', 'xlt', 'xltm', 'xltx'];
const slide = ['fodp', 'odp', 'otp', 'pot', 'potm', 'potx', 'pps', 'ppsm', 'ppsx', 'ppt', 'pptm', 'pptx'];
const image = ["jpeg", "png", "gif", "bmp", "jpg"];
const video = ['mp4', 'webm', 'ogg', 'mov', 'avi', 'mkv'];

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
 * 根据文件类型判断文件是否可以预览（office、图片、视频、pdf）
 * @param fileType 文件类型
 */
export const isPreviewable = (fileType: string) => {
    return isOffice(fileType) || isImage(fileType) || isVideo(fileType) || fileType === 'pdf';
}
