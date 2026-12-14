// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

package sample;

public class DomainArchTest {
  void rule() {
    noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAPackage("..infra..");
  }
}
