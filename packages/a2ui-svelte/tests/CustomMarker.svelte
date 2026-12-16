<script lang="ts">
  // 测试用的最小自定义组件：只证明注册表里的组件能被渲染，不读 dataModel。
  let { node }: { node: { type: string } } = $props()
</script>

<span class="custom-marker" data-type={node.type}>custom</span>
