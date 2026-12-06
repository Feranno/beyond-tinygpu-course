# cocotb + Icarus Verilog runner for unit tests.
#   make -C test DUT=alu                 # run test/test_alu.py against rtl/alu.sv
#   make -C test DUT=alu DATA_BITS=16    # same test, different width
#   make -C test DUT=registers PARAMS="THREAD_ID=2"
#   make -C test DUT=registers TEST=test_reset_values   # run only matching tests
SIM          ?= icarus
TOPLEVEL_LANG = verilog
DUT          ?= alu

# RTL=../solutions/rtl tests the worked solutions instead of your rtl/.
RTL     ?= ../rtl
RTL_DIR := $(abspath $(RTL))

# Each test compiles only the module under test plus the modules it places
# inside itself, so a half-finished exercise can't break other tests.
# (The playground reads these DEPS_ lines too: keep one per line.)
DEPS_core := scheduler fetcher decoder registers alu lsu pc
DEPS_gpu  := dcr dispatcher mem_controller core scheduler fetcher decoder registers alu lsu pc

# Package first, then the dependencies, then the module itself.
VERILOG_SOURCES = $(RTL_DIR)/gpu_pkg.sv $(foreach m,$(DEPS_$(DUT)) $(DUT),$(RTL_DIR)/$(m).sv)

COCOTB_TOPLEVEL     = $(DUT)
COCOTB_TEST_MODULES = test_$(DUT)
SIM_BUILD           = sim_build/$(DUT)

COMPILE_ARGS += -g2012
COMPILE_ARGS += $(foreach p,$(PARAMS),-P$(DUT).$(p))
ifdef DATA_BITS
COMPILE_ARGS += -P$(DUT).DATA_BITS=$(DATA_BITS)
endif

# Run only the tests whose names match TEST (a regular expression).
ifdef TEST
export COCOTB_TEST_FILTER := $(TEST)
endif

include $(shell cocotb-config --makefiles)/Makefile.sim
