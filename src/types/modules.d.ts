declare module 'tesseract.js' {
  const Tesseract: any;
  export default Tesseract;
}

declare module 'react-native-vision-camera' {
  export const Camera: any;
  export function useCameraDevice(position: 'front' | 'back'): any;
  export function useCameraPermission(): any;
}

declare module 'react-native-image-crop-picker' {
  const ImagePicker: any;
  export default ImagePicker;
}

declare module '@react-native-clipboard/clipboard' {
  const Clipboard: {
    setString(text: string): void;
  };
  export default Clipboard;
}

declare module '@react-native-ml-kit/text-recognition' {
  export interface OCRBoundingBox {
    left?: number;
    top?: number;
    width?: number;
    height?: number;
  }

  export interface OCRElement {
    text?: string;
    value?: string;
    boundingBox?: OCRBoundingBox;
    frame?: { x?: number; y?: number; width?: number; height?: number };
    x?: number;
    y?: number;
  }

  export interface OCRLine {
    text?: string;
    elements?: OCRElement[];
    boundingBox?: OCRBoundingBox;
    frame?: { x?: number; y?: number; width?: number; height?: number };
    x?: number;
    y?: number;
  }

  export interface OCRBlock {
    text?: string;
    lines?: OCRLine[];
    elements?: OCRLine[];
    boundingBox?: OCRBoundingBox;
    frame?: { x?: number; y?: number; width?: number; height?: number };
    x?: number;
    y?: number;
  }

  export interface TextRecognitionResult {
    text: string;
    blocks?: OCRBlock[];
    textBlocks?: OCRBlock[];
  }

  const TextRecognition: {
    recognize(imageURL: string): Promise<TextRecognitionResult>;
  };

  export default TextRecognition;
}

declare module 'react-native-file-viewer' {
  const FileViewer: {
    open(path: string, options?: { showOpenWithDialog?: boolean }): Promise<void>;
  };

  export default FileViewer;
}