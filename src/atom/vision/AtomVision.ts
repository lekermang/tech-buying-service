export type VisionSource = "upload" | "camera" | "screenshot" | "screen" | "page";

export type VisionState = {
  cameraOn: boolean;
  indicator: boolean;
  lastSource: VisionSource | null;
  stored: boolean;
};

export class AtomVision {
  private stream?: MediaStream;
  private epoch = 0;
  state: VisionState = { cameraOn: false, indicator: false, lastSource: null, stored: false };

  async enableCamera(consent: boolean) {
    if (!consent) throw new Error("camera-consent-required");
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("camera-unavailable");
    return this.open("camera", () => navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }));
  }

  async enableScreen(consent: boolean) {
    if (!consent) throw new Error("screen-consent-required");
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("screen-unavailable");
    return this.open("screen", () => navigator.mediaDevices.getDisplayMedia({video:true, audio:false}));
  }

  private async open(source:"camera"|"screen", request:()=>Promise<MediaStream>) {
    this.disableCamera();
    const epoch = this.epoch;
    const stream = await request();
    if (this.epoch !== epoch) {
      stream.getTracks().forEach(t => t.stop());
      throw new Error("capture-cancelled");
    }
    this.stream = stream;
    this.state = {cameraOn:source === "camera",indicator:true,lastSource:source,stored:false};
    for (const track of stream.getVideoTracks()) {
      track.addEventListener("ended", () => {
        if (this.stream === stream) this.disableCamera();
      }, {once:true});
    }
    return stream;
  }

  disableCamera() {
    this.epoch++;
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
