export type VisionSource = "upload" | "camera" | "screenshot" | "screen" | "page";

export type VisionState = {
  cameraOn: boolean;
  indicator: boolean;
  lastSource: VisionSource | null;
  stored: boolean;
};

export class AtomVision {
  private stream?: MediaStream;
  state: VisionState = { cameraOn: false, indicator: false, lastSource: null, stored: false };

  async enableCamera(consent: boolean) {
    if (!consent) throw new Error("camera-consent-required");
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera-unavailable");
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    this.state = { cameraOn: true, indicator: true, lastSource: "camera", stored: false };
    return this.stream;
  }

  disableCamera() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.state = { ...this.state, cameraOn: false, indicator: false };
  }

  note(source: VisionSource, stored = false) {
    this.state = { ...this.state, lastSource: source, stored };
  }

  describeLimit() {
    return "Камера выключена по умолчанию. Распознавание эмоций по лицу не выполняется.";
  }
}
