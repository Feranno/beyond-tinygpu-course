# One step sandbox. The playground runs this for you; from a terminal:
#   make -C sandbox sim TASK=alu TESTS=alu_1,alu_2
# TASK is your file (alu.sv), TESTS the parts to check.
# SRC=solutions checks the worked solution instead of your file.
SIM ?= icarus
TOPLEVEL_LANG = verilog
COMPILE_ARGS += -g2012
export PYTHONPATH := $(CURDIR)/tests:$(PYTHONPATH)

SRC ?= .

# From course.json, per step (see course_info.py):
#   DEPS   your own earlier modules a step wires together (core, gpu, steps 13-17). They come from
#          the same folder as your file, so SRC=solutions uses the solutions' copies.
#   BENCH  test-bench files, and TOP the bench module the tests drive (steps 13-17).
ifdef TASK
DEPS  ?= $(shell python3 course_info.py $(TASK) uses)
BENCH ?= $(shell python3 course_info.py $(TASK) bench)
TOP   ?= $(shell python3 course_info.py $(TASK) top)
VERILOG_SOURCES     = $(foreach d,$(DEPS),$(abspath $(SRC))/$(d).sv) $(addprefix $(CURDIR)/,$(BENCH)) $(abspath $(SRC))/$(TASK).sv
COCOTB_TOPLEVEL     = $(if $(TOP),$(TOP),$(TASK))
COCOTB_TEST_MODULES = $(TESTS)
SIM_BUILD           = sim_build/$(notdir $(abspath $(SRC)))-$(TASK)
include $(shell cocotb-config --makefiles)/Makefile.sim
endif

solutions:
	$(MAKE) --no-print-directory sim SRC=solutions TASK=alu TESTS=alu_1,alu_2,alu_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=registers TESTS=registers_1,registers_2,registers_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=decoder TESTS=decoder_1,decoder_2,decoder_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=pc TESTS=pc_1,pc_2,pc_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=lsu TESTS=lsu_1,lsu_2,lsu_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=fetcher TESTS=fetcher_1,fetcher_2
	$(MAKE) --no-print-directory sim SRC=solutions TASK=mem_controller TESTS=mem_controller_1,mem_controller_2,mem_controller_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=dcr TESTS=dcr_1
	$(MAKE) --no-print-directory sim SRC=solutions TASK=scheduler TESTS=scheduler_1,scheduler_2,scheduler_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=dispatcher TESTS=dispatcher_1,dispatcher_2,dispatcher_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=core TESTS=core_1,core_2,core_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=gpu TESTS=gpu_1,gpu_2,gpu_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=divergence TESTS=divergence_1,divergence_2,divergence_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=cache TESTS=cache_1,cache_2,cache_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=pipeline TESTS=pipeline_1,pipeline_2,pipeline_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=warps TESTS=warps_1,warps_2,warps_3
	$(MAKE) --no-print-directory sim SRC=solutions TASK=tt_um_beyond_tinygpu TESTS=tapeout_1,tapeout_2,tapeout_3


.PHONY: solutions

clean::
	rm -rf sim_build results.xml tests/__pycache__
