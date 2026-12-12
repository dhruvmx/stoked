import Foundation
import ScreenCaptureKit
import CoreMedia

@available(macOS 13.0, *)
final class Sink: NSObject, SCStreamOutput, SCStreamDelegate {
    func stream(_ stream: SCStream, didOutputSampleBuffer sample: CMSampleBuffer,
                of type: SCStreamOutputType) {
        guard type == .audio, let block = CMSampleBufferGetDataBuffer(sample) else { return }
        let n = CMBlockBufferGetDataLength(block)
        var bytes = Data(count: n)
        let status = bytes.withUnsafeMutableBytes { p in
            CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: n, destination: p.baseAddress!)
        }
        if status == noErr { FileHandle.standardOutput.write(bytes) }
    }
    func stream(_ stream: SCStream, didStopWithError error: Error) { exit(1) }
}

if #available(macOS 13.0, *) {
    let sink = Sink()
    let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
    guard let display = content.displays.first else { exit(1) }
    let filter = SCContentFilter(display: display, excludingWindows: [])
    let config = SCStreamConfiguration()
    config.width = 2
    config.height = 2
    config.capturesAudio = true
    config.excludesCurrentProcessAudio = true
    config.sampleRate = 16000
    config.channelCount = 1
    let stream = SCStream(filter: filter, configuration: config, delegate: sink)
    try stream.addStreamOutput(sink, type: .audio, sampleHandlerQueue: DispatchQueue(label: "stoked.audio"))
    try await stream.startCapture()
    while true { try await Task.sleep(nanoseconds: 1_000_000_000) }
} else { exit(1) }
