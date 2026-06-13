import axios from 'axios';

export interface TempFileInfo {
    viewUUID: string;
    fileType: string;
    fileName: string;
}

/**
 * 从私有文件URL中提取UUID
 * 例如 /file/private/abc123 → abc123
 * 也兼容带 /api 前缀的路径 /api/file/private/abc123
 */
export function extractUUID(url: string): string {
    if (!url) return '';
    const match = url.match(/\/file\/private\/([^/?]+)/);
    return match ? match[1] : '';
}

/**
 * 构造临时访问URL
 */
export function buildTempUrl(viewUUID: string): string {
    return `/api/file/privateTemp/${viewUUID}`;
}

/**
 * 获取单个文件的临时访问链接（需要认证）
 */
export async function getTempUrl(fileUUID: string): Promise<TempFileInfo | null> {
    try {
        const { data: res } = await axios.get(`/api/file/downPrivateTemp/${fileUUID}`);
        if (res.status === 1 && res.data) {
            return {
                viewUUID: res.data.viewUUID,
                fileType: res.data.fileType,
                fileName: res.data.file?.fileName || '',
            };
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * 批量获取临时访问链接（需要认证）
 */
export async function batchTempUrls(uuids: string[]): Promise<Record<string, TempFileInfo>> {
    if (!uuids || uuids.length === 0) return {};
    try {
        const { data: res } = await axios.post('/api/file/batchTempUrls', { uuids });
        if (res.status === 1 && res.data) {
            const result: Record<string, TempFileInfo> = {};
            for (const [fileUUID, info] of Object.entries(res.data as Record<string, any>)) {
                result[fileUUID] = {
                    viewUUID: info.viewUUID,
                    fileType: info.fileType,
                    fileName: info.fileName || '',
                };
            }
            return result;
        }
        return {};
    } catch {
        return {};
    }
}

// ---------- 文件类型判断 ----------

const imageExts = ['jpeg', 'png', 'gif', 'bmp', 'jpg'];
const videoExts = ['mp4', 'webm', 'ogg', 'mov', 'avi', 'mkv'];
const wordExts = ['doc', 'docm', 'docx', 'docxf', 'dot', 'dotm', 'dotx', 'epub', 'fodt', 'fb2', 'htm', 'html', 'mht', 'odt', 'oform', 'ott', 'oxps', 'rtf', 'txt', 'djvu', 'xml', 'xps'];
const cellExts = ['csv', 'fods', 'ods', 'ots', 'xls', 'xlsb', 'xlsm', 'xlsx', 'xlt', 'xltm', 'xltx'];
const slideExts = ['fodp', 'odp', 'otp', 'pot', 'potm', 'potx', 'pps', 'ppsm', 'ppsx', 'ppt', 'pptm', 'pptx'];

export function isImageType(fileType: string): boolean {
    return imageExts.includes(fileType?.toLowerCase());
}

export function isVideoType(fileType: string): boolean {
    return videoExts.includes(fileType?.toLowerCase());
}

export function isOfficeType(fileType: string): boolean {
    const ft = fileType?.toLowerCase();
    return wordExts.includes(ft) || cellExts.includes(ft) || slideExts.includes(ft);
}

export function isPreviewable(fileType: string): boolean {
    const ft = fileType?.toLowerCase();
    return isImageType(ft) || isVideoType(ft) || ft === 'pdf' || isOfficeType(ft);
}

/**
 * 获取 Office 文档类型（OnlyOffice 需要）
 */
export function getOfficeDocumentType(fileType: string): 'word' | 'cell' | 'slide' {
    const ft = fileType?.toLowerCase();
    if (cellExts.includes(ft)) return 'cell';
    if (slideExts.includes(ft)) return 'slide';
    return 'word';
}
