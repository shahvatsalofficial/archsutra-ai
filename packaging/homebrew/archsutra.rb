# Installs ArchSutra from npm. Not submitted to homebrew-core.
class Archsutra < Formula
  desc "Offline architecture audit CLI"
  homepage "https://github.com/shahvatsalofficial/archsutra-ai"
  url "https://registry.npmjs.org/archsutra-ai/-/archsutra-ai-0.8.0.tgz"
  license "Apache-2.0"
  depends_on "node"

  def install
    system "npm", "install", *std_npm_args
    bin.install_symlink Dir["#{libexec}/bin/*"]
  end

  test do
    system bin/"archsutra", "version"
  end
end
