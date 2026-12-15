/**
 * A playlist to try the app with before adding your own: public test streams that video players
 * are tested against (Apple's HLS examples, Mux's and Unified Streaming's demo films).
 */
export const SAMPLE_NAME = 'Sample streams'

export const SAMPLE = `#EXTM3U
#PLAYLIST:${SAMPLE_NAME}
#EXTINF:-1 tvg-chno="1" group-title="Test patterns",BipBop (subtitles and captions)
https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8
#EXTINF:-1 tvg-chno="2" group-title="Test patterns",BipBop 16:9
https://devstreaming-cdn.apple.com/videos/streaming/examples/bipbop_16x9/bipbop_16x9_variant.m3u8
#EXTINF:-1 tvg-chno="3" group-title="Open films",Big Buck Bunny
https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8
#EXTINF:-1 tvg-chno="4" group-title="Open films",Tears of Steel
https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8
`
