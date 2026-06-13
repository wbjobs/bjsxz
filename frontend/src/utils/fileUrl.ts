/**
 * 私有文件预览相关的 URL 工具。
 * 统一在此处构建临时访问 URL 与解析预览信息，组件内不再手动拼接 /api 或硬编码域名。
 */
import { FileUploadControllerDownPrivateTemp } from '@/api/FileUploadControllerApi';

/** 后端 downPrivateTemp 返回的预览分类 */
export type PreviewCategory = 'image' | 'pdf' | 'video' | 'office' | 'download';

/** 解析后的预览信息 */
export interface PreviewInfo {
  fileUUID: string;
  category: PreviewCategory;
  fileType: string;
  contentType: string;
  fileName: string;
  previewable: boolean;
  viewUUID?: string;
  /** 浏览器内联可用的临时访问相对 URL（download 类型为空） */
  previewUrl: string;
}

const CELL = ['csv', 'fods', 'ods', 'ots', 'xls', 'xlsb', 'xlsm', 'xlsx', 'xlt', 'xltm', 'xltx'];
const SLIDE = ['fodp', 'odp', 'otp', 'pot', 'potm', 'potx', 'pps', 'ppsm', 'ppsx', 'ppt', 'pptm', 'pptx'];

/**
 * 根据临时令牌 viewUUID 构建临时访问 URL（同源相对地址，浏览器可直接内联加载）。
 * 对应后端 GET /file/privateTemp/:viewUUID（图片/pdf/视频内联，视频支持 Range）。
 */
export function tempViewUrl(viewUUID: string): string {
  return `/api/file/privateTemp/${viewUUID}`;
}

/**
 * 构建临时访问的绝对 URL。
 * 仅用于 OnlyOffice 预览：文档服务器在服务端抓取该 URL，必须是可达的绝对地址，
 * 不能用相对路径。此处用当前站点 origin 派生，替代旧的硬编码域名。
 */
export function absoluteTempViewUrl(viewUUID: string): string {
  return `${window.location.origin}${tempViewUrl(viewUUID)}`;
}

/**
 * office 文件后缀到 OnlyOffice documentType 的映射。
 * 默认按 word 处理（含 doc/txt/html 等文字类）。
 */
export function officeDocumentType(fileType?: string): 'word' | 'cell' | 'slide' {
  const t = (fileType || '').toLowerCase();
  if (CELL.includes(t)) return 'cell';
  if (SLIDE.includes(t)) return 'slide';
  return 'word';
}

/**
 * 从存储值中提取 fileUUID。
 * 兼容两种入参：
 *  - 完整 url，例如 /file/private/<UUID>
 *  - 直接就是 <UUID>
 */
export function extractFileUUID(urlOrUUID?: string): string {
  if (!urlOrUUID) return '';
  const matched = urlOrUUID.match(/\/file\/private\/([^/?#]+)/);
  return matched ? matched[1] : urlOrUUID;
}

/**
 * 解析私有文件的预览信息：调用后端 downPrivateTemp 鉴权后获取分类与临时令牌。
 * 这是前端唯一发起临时令牌申请、并据此构建预览 URL 的地方。
 * @param srcOrUUID 完整 url（/file/private/<UUID>）或直接的 fileUUID
 * @returns 解析失败（不存在/过期/无权限）返回 null
 */
export async function resolvePreviewInfo(srcOrUUID?: string): Promise<PreviewInfo | null> {
  const fileUUID = extractFileUUID(srcOrUUID);
  if (!fileUUID) return null;
  const { data: res } = await FileUploadControllerDownPrivateTemp(fileUUID);
  if (!res || res.status !== 1 || !res.data) return null;
  const info = res.data;
  return {
    fileUUID,
    category: info.category,
    fileType: info.fileType,
    contentType: info.contentType,
    fileName: info.fileName,
    previewable: info.previewable,
    viewUUID: info.viewUUID,
    previewUrl: info.viewUUID ? tempViewUrl(info.viewUUID) : '',
  };
}
