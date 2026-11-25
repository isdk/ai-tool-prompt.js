interface RegExp {
  toJSON: () => string;
}

/* eslint-disable-next-line no-extend-native -- 刻意给 RegExp 挂 toJSON：YAML/JSON 序列化时保留正则源 */
RegExp.prototype.toJSON = function (this: RegExp) {
  return this.toString()
}
