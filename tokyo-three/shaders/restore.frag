// 被桥墩挡住的物体要在深度测试时被剔除。只恢复颜色会把车画到桥墩上。
uniform sampler2D colorMap, zMap;
void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  gl_FragColor = texelFetch(colorMap, pixel, 0);
  gl_FragDepth = texelFetch(zMap, pixel, 0).r;
}
